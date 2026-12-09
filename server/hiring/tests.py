from datetime import timedelta

from cryptography.fernet import Fernet
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from portal.models import Department, Role

from .models import Audit, Document, HiringCase, Notice, Participation, Stage, Visit
from .workflow import ACADEMIC, next_business_day, remind


class HiringTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.users = {}
        for role in [*Role.values, ACADEMIC]:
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
            "start": self.today + timedelta(days=28),
            "visit_from": self.today + timedelta(days=2),
            "representative": self.users[Role.MANAGER].pk,
            "competition": self.today - timedelta(days=5),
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

    def test_builds_four_routes(self):
        for staff in HiringCase.Staff.values:
            for employment in HiringCase.Employment.values:
                with self.subTest(staff=staff, employment=employment):
                    primary = employment == "primary"
                    pps = staff == "faculty"
                    case = self.create_case(staff, employment, first_job=True)
                    stages, docs = [set(query.values_list("code", flat=True)) for query in (case.stages, case.documents)]
                    self.assertEqual("extract" in stages, pps)
                    self.assertEqual("meeting" in stages, pps)
                    self.assertEqual("military" in stages, primary)
                    self.assertEqual("work_record_first" in docs, primary)
                    self.assertEqual("insurance" in docs, not primary)
                    self.assertEqual("work_record_external" in docs, not primary)
                    self.assertEqual("research" in docs, pps)
                    self.assertTrue({"signed_application", "photo", "consent", "medical_result", "psychiatric_result",
                                     "briefing_sheet", "criminal"} <= docs)
                    self.assertEqual(self.client.get(reverse("hiring:case", args=[case.pk])).status_code, 200)

    def test_rejects_faculty_without_competition_and_route_applies_exemptions(self):
        self.login(Role.HR)
        response = self.client.post(reverse("hiring:new"), {"staff": "faculty"})
        self.assertContains(response, "Укажите дату прохождения конкурса")
        case = self.create_case("admin", military=False, medical=HiringCase.Coverage.NOT_REQUIRED,
                                psychiatric=HiringCase.Coverage.NOT_REQUIRED,
                                criminal_record=HiringCase.Coverage.NOT_REQUIRED)
        self.assertFalse(case.stages.filter(code__in=["military", "directions", "medical"]).exists())
        self.assertFalse(case.documents.filter(code="criminal").exists())

    def test_staff_sequence_and_candidate_access(self):
        case = self.create_case()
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
        case.stages.filter(code__in=["application", "handoff", "extract"]).update(status=Stage.Status.DONE)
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
        case = self.create_case("admin", military=False)
        self.review(case, "signed_application", Role.MANAGER)
        self.assertEqual(self.mark_stage(case, "application", Role.MANAGER).status_code, 302)
        self.assertEqual(self.mark_stage(case, "handoff", Role.MANAGER).status_code, 302)
        for doc in case.documents.filter(stage__code="documents"):
            self.assertEqual(self.review(case, doc.code, Role.HR).status_code, 302)
        self.assertEqual(self.mark_stage(case, "documents", Role.HR).status_code, 302)
        self.assertContains(self.mark_stage(case, "visit", Role.HR), "Отметьте состоявшийся визит.")
        Visit.objects.create(case=case, time=timezone.now(), status=Visit.Status.DONE)
        self.assertEqual(self.client.get(reverse("hiring:schedule")).status_code, 200)
        for stage in case.stages.filter(code__in=["visit", "directions", "medical", "briefing", "contract", "order", "access"]):
            for doc in stage.documents.filter(required=True):
                self.assertEqual(self.review(case, doc.code, Role.HR).status_code, 302)
            self.assertEqual(self.mark_stage(case, stage.code, Role.HR).status_code, 302)
        self.assertFalse(case.stages.exclude(status=Stage.Status.DONE).exists())
        self.assertContains(self.client.get(reverse("hiring:report")), "Завершено")

    def test_encrypted_documents_and_download_scope(self):
        case = self.create_case()
        doc = case.documents.get(code="passport")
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
        stage = case.stages.first()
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
        self.assertEqual(Audit.objects.count(), 1)
