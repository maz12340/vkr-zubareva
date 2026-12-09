from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from hiring.models import Document, HiringCase, Meeting, Stage
from hiring.workflow import ACADEMIC, generate, notify, record
from portal.models import Department


class Command(BaseCommand):
    help = "Создаёт четыре учебных маршрута приёма в Финансовый университет."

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
        faculty, _ = Department.objects.get_or_create(name="Кафедра информационных технологий")
        admin, _ = Department.objects.get_or_create(name="Административное подразделение")
        today = timezone.localdate()
        primary, external = HiringCase.Employment.values
        administrative, teaching = HiringCase.Staff.values
        rows = [
            ("employee", "Старший преподаватель", teaching, primary, faculty, 14),
            ("employee2", "Специалист учебного офиса", administrative, primary, admin, 20),
            ("employee3", "Преподаватель", teaching, external, faculty, 24),
            ("employee4", "Администратор подразделения", administrative, external, admin, 30),
        ]
        for login, position, staff, employment, department, days in rows:
            case, added = HiringCase.objects.get_or_create(employee=users.get(username=login), staff=staff,
                employment=employment, defaults={
                    "coordinator": coordinator, "representative": representative, "position": position,
                    "department": department, "start": today + timedelta(days=days), "visit_from": today,
                    "academic_lead": lead if staff == teaching else None,
                    "competition": today - timedelta(days=7) if staff == teaching else None,
                    "military": login == "employee", "first_job": login == "employee2",
                    "has_tax_certificate": login != "employee2",
                })
            if added:
                generate(case)
                record(case, coordinator, "Создана учебная карточка.")
                if login == "employee":
                    stages = case.stages.filter(code__in=["application", "handoff", "extract"])
                    stages.update(status=Stage.Status.DONE, completed=timezone.now())
                    case.documents.filter(stage__in=stages).update(status=Document.Status.ACCEPTED)
                    notify(case, case.employee, "demo-visit", "Заявление и выписка поступили в УКО. Можно записаться на визит.")
        Meeting.objects.get_or_create(department=faculty, author=lead, title="Вводное собрание ППС",
            defaults={"time": timezone.now() + timedelta(days=16),
                      "url": "https://example.org/", "materials": "https://example.org/"})
        self.stdout.write(self.style.SUCCESS("Учебные маршруты приёма в ФУ готовы."))
