from datetime import date, timedelta

from cryptography.fernet import Fernet
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import connection
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from portal.models import Department, Role

from .models import Audit, Document, HiringCase, Notice, Participation, Stage, Visit
from .process import ACADEMIC, BRIEFINGS, BRIEFING_CODES, FIRE, MILITARY, TEAM_LABELS, competition_deadline
from .workflow import generate, next_business_day, remind


class HiringTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.users = {}
        for role in dict.fromkeys([*Role.values, ACADEMIC, *TEAM_LABELS]):
            user = get_user_model().objects.create_user(role)
            user.groups.add(Group.objects.get_or_create(name=role)[0])
            cls.users[role] = user
        cls.stranger = get_user_model().objects.create_user("other_employee")
        cls.stranger.groups.add(Group.objects.get(name=Role.EMPLOYEE))
        cls.department = Department.objects.create(name="Кафедра")
        cls.today = timezone.localdate()

    def login(self, role):
        self.client.force_login(self.users[role])

    def create_case(self, staff="faculty", employment="primary", **extra):
        self.login(Role.HR)
        values = {
            "employee": self.users[Role.EMPLOYEE].pk,
            "department": self.department.pk,
            "position": "Инженер" if staff == "admin" else "Преподаватель",
            "staff": staff,
            "employment": employment,
            "start": self.today + timedelta(days=20),
            "competition": self.today - timedelta(days=2) if staff == "faculty" else "",
            "visit_from": self.today + timedelta(days=2),
            "representative": self.users[Role.MANAGER].pk,
            "academic_lead": self.users[ACADEMIC].pk,
            "military": True,
            "medical": HiringCase.Coverage.STANDARD,
            "psychiatric": HiringCase.Coverage.STANDARD,
            "criminal_record": HiringCase.Coverage.STANDARD,
            **extra,
        }
        response = self.client.post(reverse("hiring:new"), values)
        self.assertEqual(response.status_code, 302, response.context and response.context.get("form").errors)
        return HiringCase.objects.latest("pk")

    def mark_stage(self, case, code, role):
        self.login(role)
        stage = case.stages.get(code=code)
        return self.client.post(reverse("hiring:stage", args=[case.pk, stage.pk]),
                                {"due": stage.due, "status": Stage.Status.DONE})

    def review(self, case, code, role):
        self.login(role)
        doc = case.documents.get(code=code)
        return self.client.post(reverse("hiring:document", args=[case.pk, doc.pk, "review"]),
                                {"status": Document.Status.ACCEPTED})

    def release(self, case):
        prior = case.stages.filter(code__in=["application", "handoff", "extract", "documents"])
        prior.update(status=Stage.Status.DONE, completed=timezone.now())
        case.documents.filter(stage__in=prior).update(status=Document.Status.ACCEPTED)
        self.assertEqual(self.mark_stage(case, "release", Role.HR).status_code, 302)
        case.refresh_from_db()

    def test_builds_routes_for_all_categories_and_employment_types(self):
        for staff in HiringCase.Staff.values:
            for employment in HiringCase.Employment.values:
                with self.subTest(staff=staff, employment=employment):
                    primary = employment == "primary"
                    pps = staff == "faculty"
                    case = self.create_case(staff, employment, first_job=True)
                    stages, docs = [set(query.values_list("code", flat=True)) for query in (case.stages, case.documents)]
                    self.assertEqual("extract" in stages, pps)
                    self.assertTrue({"application", "contract"} <= stages)
                    self.assertEqual("meeting" in stages, pps)
                    self.assertEqual("military" in stages, primary)
                    self.assertEqual("work_record_first" in docs, primary)
                    self.assertEqual("insurance" in docs, not primary)
                    self.assertEqual("work_record_external" in docs, not primary)
                    self.assertEqual("research" in docs, primary or staff in {"faculty", "scientific", "teacher"})
                    self.assertEqual("medical_book" in docs, staff == "teacher")
                    self.assertTrue(BRIEFING_CODES.issubset(stages))
                    self.assertTrue({"photo", "consent", "medical_result", "psychiatric_result",
                                     "briefing_sheet", "criminal"} <= docs)
                    self.assertEqual(self.client.get(reverse("hiring:case", args=[case.pk])).status_code, 200)

    def test_faculty_competition_deadline_and_route_exemptions(self):
        self.login(Role.HR)
        response = self.client.get(reverse("hiring:new"))
        self.assertContains(response, "id_competition")
        faculty = self.create_case("faculty", start=self.today + timedelta(days=90))
        self.assertEqual(faculty.stages.get(code="contract").due, competition_deadline(faculty.competition))
        self.assertEqual(competition_deadline(date(2026, 1, 31)), date(2026, 2, 28))
        self.assertEqual(competition_deadline(date(2026, 12, 31)), date(2027, 1, 31))
        faculty.stages.filter(code__in=["application", "handoff", "documents"]).update(status=Stage.Status.DONE)
        self.assertContains(self.mark_stage(faculty, "release", Role.HR), "Сначала завершите предыдущие этапы.")
        case = self.create_case("admin", military=False, medical=HiringCase.Coverage.NOT_REQUIRED,
                                psychiatric=HiringCase.Coverage.NOT_REQUIRED,
                                criminal_record=HiringCase.Coverage.NOT_REQUIRED)
        self.assertFalse(case.stages.filter(code__in=["military", "directions", "medical"]).exists())
        self.assertFalse(case.documents.filter(code="criminal").exists())

    def test_staff_sequence_and_candidate_access(self):
        case = self.create_case("admin")
        self.assertContains(self.mark_stage(case, "handoff", Role.MANAGER), "Сначала завершите предыдущие этапы.")
        self.assertContains(self.mark_stage(case, "application", Role.MANAGER), "обязательные документы")
        self.assertEqual(self.review(case, "signed_application", Role.MANAGER).status_code, 302)
        self.assertEqual(self.mark_stage(case, "application", Role.MANAGER).status_code, 302)
        self.assertEqual(self.mark_stage(case, "handoff", Role.MANAGER).status_code, 302)
        self.assertEqual(self.review(case, "passport", Role.MANAGER).status_code, 404)
        self.assertEqual(self.mark_stage(case, "contract", Role.EMPLOYEE).status_code, 404)
        self.client.force_login(self.stranger)
        self.assertEqual(self.client.get(reverse("hiring:case", args=[case.pk])).status_code, 404)

    def test_uko_visit_needs_handoff_and_request_creates_pass_status(self):
        case = self.create_case()
        path = reverse("hiring:request_visit", args=[case.pk])
        self.login(Role.EMPLOYEE)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.release(case)
        self.login(Role.EMPLOYEE)
        when = timezone.localtime() + timedelta(days=4)
        self.assertEqual(self.client.post(path, {"time": when.isoformat(), "needs_pass": "on"}).status_code, 302)
        visit = case.visits.get()
        self.assertEqual(visit.pass_status, Visit.Pass.REQUESTED)
        self.assertEqual(self.client.get(path).status_code, 404)
        review = reverse("hiring:review_visit", args=[case.pk, visit.pk])
        self.assertEqual(self.client.get(review).status_code, 404)
        self.login(Role.HR)
        self.assertEqual(self.client.post(review, {"time": when.isoformat(), "location": "Вход А",
                         "status": "confirmed", "pass_status": "ready"}).status_code, 302)
        visit.refresh_from_db()
        self.assertEqual((visit.status, visit.pass_status), (Visit.Status.CONFIRMED, Visit.Pass.READY))
        self.assertTrue(case.notices.filter(recipient=self.users[Role.EMPLOYEE], key__startswith="visit:").exists())

    def test_administrative_route_reaches_employment(self):
        case = self.create_case("admin", military=True)
        self.review(case, "signed_application", Role.MANAGER)
        self.assertEqual(self.mark_stage(case, "application", Role.MANAGER).status_code, 302)
        self.assertEqual(self.mark_stage(case, "handoff", Role.MANAGER).status_code, 302)
        for doc in case.documents.filter(stage__code="documents"):
            self.assertEqual(self.review(case, doc.code, Role.HR).status_code, 302)
        self.assertEqual(self.mark_stage(case, "documents", Role.HR).status_code, 302)
        self.assertEqual(self.mark_stage(case, "release", Role.HR).status_code, 302)
        self.assertContains(self.mark_stage(case, "visit", Role.HR), "Отметьте состоявшийся визит.")
        Visit.objects.create(case=case, time=timezone.now(), status=Visit.Status.DONE)
        self.assertEqual(self.client.get(reverse("hiring:schedule")).status_code, 200)
        self.assertEqual(self.mark_stage(case, "fire", FIRE).status_code, 302)
        self.assertContains(self.mark_stage(case, "contract", Role.HR), "Сначала завершите предыдущие этапы.")
        for stage in case.stages.exclude(code__in=["application", "handoff", "documents", "release", "fire"]):
            for doc in stage.documents.filter(required=True):
                self.assertEqual(self.review(case, doc.code, Role.HR).status_code, 302)
            self.assertEqual(self.mark_stage(case, stage.code, stage.owner).status_code, 302)
        self.assertFalse(case.stages.exclude(status=Stage.Status.DONE).exists())
        self.login(Role.HR)
        self.assertContains(self.client.get(reverse("hiring:report")), "Завершено")

    def test_encrypted_documents_and_download_scope(self):
        case = self.create_case()
        self.release(case)
        doc = case.documents.get(code="medical_result")
        doc.status = Document.Status.RETURNED
        doc.save(update_fields=["status"])
        upload = reverse("hiring:document", args=[case.pk, doc.pk, "upload"])
        download = reverse("hiring:file", args=[case.pk, doc.pk])
        sample = b"%PDF-1.6\nsynthetic test document"
        key = Fernet.generate_key()
        self.login(Role.EMPLOYEE)
        with override_settings(HIRING_DOCUMENT_KEY=key.decode(), DEMO_MODE=True):
            self.assertEqual(self.client.get(upload).status_code, 404)
        with override_settings(HIRING_DOCUMENT_KEY=key.decode(), DEMO_MODE=False):
            self.assertEqual(self.client.get(upload).status_code, 404)
            response = self.client.post(upload, {"file": SimpleUploadedFile("test.pdf", sample)}, secure=True)
            self.assertEqual(response.status_code, 302)
            doc.refresh_from_db()
            self.assertTrue(doc.encrypted_file)
            self.assertNotEqual(doc.encrypted_file, sample)
            self.assertEqual(Fernet(key).decrypt(doc.encrypted_file), sample)
            self.login(ACADEMIC)
            self.assertEqual(self.client.get(download, secure=True).status_code, 404)
            self.login(Role.HR)
            self.assertEqual(self.client.get(download, secure=True).content, sample)
            self.assertTrue(case.audit.filter(action__startswith="Скачан документ").exists())

    def test_meeting_invitation_registration_and_feedback(self):
        case = self.create_case()
        self.release(case)
        when = timezone.localtime() + timedelta(days=2)
        self.login(ACADEMIC)
        self.assertEqual(self.client.post(reverse("hiring:meeting_new", args=[case.pk]), {
            "title": "Вводное собрание", "time": when.isoformat(), "url": "https://example.org/meeting",
        }).status_code, 302)
        meeting = case.department.hiring_meetings.get()
        self.assertTrue(case.notices.filter(recipient=case.employee, key__startswith="meeting:").exists())
        self.login(Role.EMPLOYEE)
        registration = reverse("hiring:register", args=[case.pk, meeting.pk])
        self.assertEqual(self.client.post(registration).status_code, 302)
        self.assertEqual(self.client.post(registration).status_code, 302)
        self.assertEqual(Participation.objects.count(), 1)
        self.assertEqual(self.client.post(reverse("hiring:question_new", args=[case.pk, meeting.pk]),
                                         {"text": "Где учебные материалы?"}).status_code, 302)
        item = case.questions.get()
        self.login(ACADEMIC)
        self.assertEqual(self.client.post(reverse("hiring:question", args=[case.pk, meeting.pk, item.pk]),
                                         {"answer": "Ссылка добавлена в карточку."}).status_code, 302)
        self.login(Role.EMPLOYEE)
        self.assertContains(self.client.get(reverse("hiring:case", args=[case.pk])), "Ссылка добавлена в карточку.")
        self.assertEqual(self.client.get(reverse("hiring:report")).status_code, 404)

    def test_reminders_are_idempotent_and_reports_render(self):
        case = self.create_case()
        self.release(case)
        stage = case.stages.get(code="visit")
        stage.due = next_business_day(self.today)
        stage.save(update_fields=["due"])
        remind()
        count = Notice.objects.count()
        self.assertTrue(Notice.objects.filter(case=case, recipient=case.employee, key__startswith=f"stage:{stage.pk}:").exists())
        remind()
        self.assertEqual(Notice.objects.count(), count)
        self.login(Role.HR)
        path = reverse("hiring:report")
        self.assertContains(self.client.get(path), "Количество сотрудников по этапам")
        self.assertContains(self.client.get(path + "?format=csv"), "Трудоустройство")
        self.assertEqual(Audit.objects.count(), 2)


    def test_access_week_contact_and_team_permissions(self):
        case = self.create_case()
        path = reverse("hiring:case", args=[case.pk])
        self.login(Role.EMPLOYEE)
        self.assertEqual(self.client.get(path).status_code, 404)
        sheet = reverse("hiring:briefing_form", args=[case.pk])
        self.assertEqual(self.client.get(sheet).status_code, 404)
        self.assertContains(self.client.get(reverse("hiring:application")), "научного работника")
        self.login(FIRE)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.release(case)
        due = timezone.localdate(case.access_from) + timedelta(days=7)
        self.assertEqual(case.stages.filter(code__in=BRIEFING_CODES, due=due).count(), 4)
        self.login(Role.EMPLOYEE)
        self.assertContains(self.client.get(sheet), "Вводный инструктаж по гражданской обороне")
        self.login(FIRE)
        self.assertEqual(self.client.get(sheet).status_code, 404)
        self.assertContains(self.client.get(path), "кабинет 136")
        self.assertNotContains(self.client.get(path), "Паспорт")
        self.assertEqual(self.mark_stage(case, "medical", FIRE).status_code, 404)
        self.assertEqual(self.mark_stage(case, "military", MILITARY).status_code, 404)
        response = self.client.get(reverse("hiring:contacts"))
        self.assertContains(response, "+7 (499) 943-93-52")
        self.assertContains(response, "10:00–12:00, 15:00–16:00")

    def test_refusal_prevents_signature_and_staff_access(self):
        case = self.create_case("admin")
        self.release(case)
        path = reverse("hiring:decline", args=[case.pk])
        self.login(FIRE)
        self.assertEqual(self.client.post(path, {"reason": "medical", "confirmed": "on"}).status_code, 404)
        self.login(Role.HR)
        self.assertEqual(self.client.post(path, {"reason": "medical", "confirmed": "on"}).status_code, 302)
        case.refresh_from_db()
        self.assertTrue(case.declined)
        self.assertEqual(self.mark_stage(case, "contract", Role.HR).status_code, 404)
        self.assertEqual(self.mark_stage(case, "fire", FIRE).status_code, 404)
        self.login(Role.EMPLOYEE)
        response = self.client.get(reverse("hiring:case", args=[case.pk]))
        self.assertContains(response, "Оформление прекращено")
        self.assertNotContains(response, "Медицинские противопоказания")

    def test_legacy_faculty_already_hired_keeps_original_route(self):
        case = HiringCase.objects.create(employee=self.users[Role.EMPLOYEE], coordinator=self.users[Role.HR],
                                         representative=self.users[Role.MANAGER], academic_lead=self.users[ACADEMIC],
                                         department=self.department, position="Преподаватель", staff="faculty",
                                         employment="primary", start=self.today, process_version=2)
        generate(case)
        old = case.stages.create(code="extract", title="Архивная выписка", owner=Role.HR,
                                 due=self.today, position=100)
        self.login(Role.HR)
        response = self.client.get(reverse("hiring:case", args=[case.pk]))
        self.assertContains(response, "Онбординг принятого преподавателя")
        self.assertNotContains(response, "Архивная выписка")
        self.assertNotContains(response, "Бланк заявления")
        self.assertEqual(self.client.get(reverse("hiring:stage", args=[case.pk, old.pk])).status_code, 404)
        self.assertEqual(self.client.post(reverse("hiring:decline", args=[case.pk]),
                                         {"reason": "medical", "confirmed": "on"}).status_code, 404)
        self.release(case)
        self.assertContains(self.mark_stage(case, "order", Role.HR), "Сначала завершите предыдущие этапы.")
        case.stages.filter(code="decision").update(status=Stage.Status.DONE, completed=timezone.now())
        self.assertEqual(self.mark_stage(case, "order", Role.HR).status_code, 302)
        case.refresh_from_db()
        self.assertIsNone(case.competition)
        self.assertFalse(case.stages.filter(code="contract").exists())

    def test_completed_contract_prevents_refusal_for_administrative_staff(self):
        case = self.create_case("admin")
        case.stages.filter(code="contract").update(status=Stage.Status.DONE, completed=timezone.now())
        self.assertEqual(self.client.get(reverse("hiring:decline", args=[case.pk])).status_code, 404)

    @override_settings(DEMO_MODE=True)
    def test_seed_starts_demo_with_all_staff_categories(self):
        call_command("seed_demo", verbosity=0)
        call_command("seed_hiring", verbosity=0)
        call_command("seed_hiring", verbosity=0)
        cases = HiringCase.objects.filter(process_version=3)
        self.assertEqual(cases.count(), 6)
        self.assertEqual(set(cases.values_list("staff", flat=True)), set(HiringCase.Staff.values))
        self.assertEqual(cases.filter(access_from__isnull=False).count(), 2)
        self.assertTrue(get_user_model().objects.filter(username="fire", groups__name=FIRE).exists())

    def test_blank_downloads_and_clean_addressees(self):
        from io import BytesIO
        from zipfile import ZipFile

        from .blank_forms import FORMS

        for code, (_, filename, _) in FORMS.items():
            response = self.client.get(reverse("hiring:blank_file", args=[code]))
            self.assertEqual(response.status_code, 200)
            self.assertIn(filename, response.headers["Content-Disposition"])
            data = b"".join(response.streaming_content)
            if code in (*HiringCase.Staff.values, "work_record_first"):
                with ZipFile(BytesIO(data)) as archive:
                    contents = archive.read("word/document.xml").decode()
                self.assertIn("Ректору Финансового университета", contents)
                self.assertNotIn("Прокофьев", contents)
        self.assertEqual(self.client.get(reverse("hiring:blank_file", args=["unknown"])).status_code, 404)

    # These probes are ordinary data with apostrophes and LIKE metacharacters.
    def assert_bound_input(self, value, request):
        statements = []

        def capture(execute, sql, params, many, context):
            if params and not many and any(isinstance(param, str) and value in param for param in params):
                statements.append(sql)
            return execute(sql, params, many, context)

        with connection.execute_wrapper(capture):
            result = request()
        self.assertTrue(statements, "Expected the input in a bound SQL parameter")
        for sql in statements:
            self.assertNotIn(value, sql)
        return result

    def test_hiring_write_and_search_use_parameters(self):
        title = "O'Connor %_ team"
        self.assert_bound_input(title, lambda: self.create_case("admin", position=title))
        self.create_case("admin", position="O'Connor AB team")
        response = self.assert_bound_input("O'Connor", lambda: self.client.get(
            reverse("hiring:index"), {"q": title}))
        self.assertEqual(response.status_code, 200)
        positions = [case.position for case, *_ in response.context["rows"]]
        self.assertEqual(positions, [title])

    def test_dashboard_search_and_login_lookup_use_parameters(self):
        self.login(Role.HR)
        response = self.assert_bound_input("D'Angelo", lambda: self.client.get(
            reverse("dashboard"), {"q": "D'Angelo"}))
        self.assertEqual(response.status_code, 200)
        self.client.logout()
        response = self.assert_bound_input("D'Angelo", lambda: self.client.post(
            reverse("login"), {"username": "D'Angelo", "password": "unregistered-user"}))
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("_auth_user_id", self.client.session)
