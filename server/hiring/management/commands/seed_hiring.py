from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from hiring.models import Document, HiringCase, Meeting, Stage
from hiring.process import ACADEMIC, BRIEFING_CODES, TEAM_LOGINS, briefing_deadline, month_deadline
from hiring.workflow import generate, notify, record
from portal.models import Department


class Command(BaseCommand):
    help = "Создаёт учебные маршруты приёма в Финансовый университет."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("Демонстрационные данные разрешены при DJANGO_DEMO_MODE=1.")
        users = get_user_model().objects
        coordinator = users.get(username="hr")
        representative = users.get(username="manager")
        lead, created = users.get_or_create(username="umr", defaults={"first_name": "Ирина", "last_name": "Крылова"})
        if created:
            lead.set_password("StartDemo2026!")
            lead.save(update_fields=["password"])
            lead.groups.add(Group.objects.get_or_create(name=ACADEMIC)[0])
        for team, login in TEAM_LOGINS.items():
            user, created = users.get_or_create(username=login, defaults={"first_name": login.capitalize(), "last_name": "Демо"})
            if created:
                user.set_password("StartDemo2026!")
                user.save(update_fields=["password"])
                user.groups.add(Group.objects.get_or_create(name=team)[0])
        scientist, created = users.get_or_create(username="employee5",
                defaults={"first_name": "Виктория", "last_name": "Белова"})
        if created:
            scientist.set_password("StartDemo2026!")
            scientist.save(update_fields=["password"])
            scientist.groups.add(Group.objects.get_or_create(name="employee")[0])
        faculty, _ = Department.objects.get_or_create(name="Кафедра информационных технологий")
        admin, _ = Department.objects.get_or_create(name="Административное подразделение")
        today = timezone.localdate()
        primary, external = HiringCase.Employment.values
        administrative, teaching = HiringCase.Staff.ADMIN, HiringCase.Staff.FACULTY
        rows = [
            ("employee", "Старший преподаватель", teaching, primary, faculty, 14),
            ("employee2", "Специалист учебного офиса", administrative, primary, admin, 20),
            ("employee3", "Преподаватель", teaching, external, faculty, 24),
            ("employee4", "Администратор подразделения", administrative, external, admin, 30),
            ("employee5", "Научный сотрудник", HiringCase.Staff.SCIENTIFIC, primary, faculty, 21),
        ]
        for login, position, staff, employment, department, days in rows:
            competition = today - timedelta(days=7) if staff == teaching else None
            start = today + timedelta(days=days)
            if competition:
                start = min(start, month_deadline(competition))
            case, added = HiringCase.objects.get_or_create(employee=users.get(username=login), staff=staff,
                employment=employment, process_version=2, defaults={
                    "coordinator": coordinator, "representative": representative, "position": position,
                    "department": department, "start": start, "visit_from": today,
                    "academic_lead": lead if staff == teaching else None,
                    "competition": competition,
                    "military": login == "employee", "first_job": login == "employee2",
                    "has_tax_certificate": login != "employee2",
                })
            if added:
                generate(case)
                record(case, coordinator, "Создана учебная карточка.")
                if login in ("employee", "employee2"):
                    issued = timezone.now()
                    case.access_from = issued
                    case.save(update_fields=["access_from"])
                    ready = ["application", "handoff", "extract", "documents", "release"]
                    if login == "employee2":
                        ready += ["visit", "directions", *BRIEFING_CODES, "medical", "decision", "contract", "order", "handoff_1c"]
                        case.decision, case.decided_at = HiringCase.Decision.PROCEED, issued
                        case.save(update_fields=["decision", "decided_at"])
                        case.visits.create(time=issued, location="Учебный визит", status="done")
                    stages = case.stages.filter(code__in=ready)
                    stages.update(status=Stage.Status.DONE, completed=issued)
                    case.documents.filter(stage__in=stages).update(status=Document.Status.ACCEPTED)
                    case.stages.filter(code__in=BRIEFING_CODES).update(due=briefing_deadline(today))
                    if login == "employee":
                        notify(case, case.employee, "access-open", "Доступ открыт. Можно записаться в УКО и пройти инструктажи.")
        Meeting.objects.get_or_create(department=faculty, author=lead, title="Вводное собрание ППС",
            defaults={"time": timezone.now() + timedelta(days=16),
                      "url": "https://example.org/", "materials": "https://example.org/"})
        self.stdout.write(self.style.SUCCESS("Учебные маршруты приёма в ФУ готовы."))
