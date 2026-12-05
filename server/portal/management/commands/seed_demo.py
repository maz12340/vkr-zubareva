from datetime import timedelta
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from portal.models import Case, Department, Item, Plan, Role, Task
from portal.services import generate


class Command(BaseCommand):
    help = "Создаёт вымышленные профили и демонстрационные карточки."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("Для демонстрационных данных установите DJANGO_DEMO_MODE=1.")
        users = get_user_model().objects
        department, _ = Department.objects.get_or_create(name="ИТ-подразделение")
        if not users.filter(username="demo-admin").exists():
            users.create_superuser("demo-admin", password="StartDemo2026!")
        profiles = [
            ("hr", "Елена", "Морозова", Role.HR),
            ("manager", "Андрей", "Орлов", Role.MANAGER),
            ("it", "Кирилл", "Лебедев", Role.IT),
            ("employee", "Анна", "Волкова", Role.EMPLOYEE),
            ("employee2", "Михаил", "Петров", Role.EMPLOYEE),
            ("employee3", "София", "Соколова", Role.EMPLOYEE),
            ("employee4", "Дмитрий", "Козлов", Role.EMPLOYEE),
        ]
        for login, first, last, role in profiles:
            group, _ = Group.objects.get_or_create(name=role)
            user, created = users.get_or_create(username=login, defaults={"first_name": first, "last_name": last})
            if created:
                user.set_password("StartDemo2026!")
                user.save(update_fields=["password"])
                user.groups.add(group)
        plan, created = Plan.objects.get_or_create(title="Стандартный онбординг ИТ", version=1)
        if created:
            for title, role, offset, critical, instructions in [
                ("Подготовить рабочее место", Role.IT, -3, True, "Проверьте готовность оборудования и рабочего места."),
                ("Создать учётную запись", Role.IT, -1, True, "Оформите необходимые доступы по согласованному списку."),
                ("Провести вводную встречу", Role.HR, 0, False, "Познакомьте сотрудника с процедурами и каналами поддержки."),
                ("Согласовать цели адаптации", Role.MANAGER, 2, False, "Обсудите ближайшие задачи и критерии завершения адаптации."),
                ("Изучить командную документацию", Role.EMPLOYEE, 5, False, "Ознакомьтесь с внутренними материалами команды."),
            ]:
                Item.objects.create(plan=plan, title=title, role=role, offset=offset,
                                    critical=critical, instructions=instructions)
            plan.published = True
            plan.save(update_fields=["published"])
        for login, position, days, done in [
            ("employee", "Frontend-разработчик", 2, 2), ("employee2", "Системный аналитик", -2, 3),
            ("employee3", "Инженер QA", 5, 1), ("employee4", "DevOps-инженер", -8, 4),
        ]:
            case, added = Case.objects.get_or_create(employee=users.get(username=login), plan=plan, defaults={
                "position": position, "department": department, "start": timezone.localdate() + timedelta(days=days),
                "actual_start": timezone.now() + timedelta(days=days) if days < 0 else None,
                "manager": users.get(username="manager"), "coordinator": users.get(username="hr"),
                "specialist": users.get(username="it"),
            })
            if added:
                generate(case.pk)
                for task in list(case.tasks.order_by("due", "pk"))[:done]:
                    task.status = Task.Status.DONE
                    task.completed = min(timezone.now(), timezone.now() + timedelta(days=days - 2))
                    task.minutes = 25
                    task.save(update_fields=["status", "completed", "minutes"])
        self.stdout.write(self.style.SUCCESS("Демонстрационные данные готовы."))
