from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from io import StringIO
from threading import Barrier
from unittest import skipUnless
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.db import IntegrityError, close_old_connections, connection, connections, transaction
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from .models import Case, Department, Event, Item, Plan, Role, Task
from .services import done_at, generate


def setup_scenario():
    users = {}
    for role in Role.values:
        group, _ = Group.objects.get_or_create(name=role)
        users[role] = get_user_model().objects.create_user(role, password="Ritm-Example-2026!")
        users[role].groups.add(group)
    department = Department.objects.create(name="ИТ-операции")
    plan = Plan.objects.create(title="Стандарт ИТ", published=True)
    for title, role, offset in [("Оборудование", Role.IT, -3), ("Учётная запись", Role.IT, -1),
                                ("Вводная встреча", Role.HR, 0), ("Цели", Role.MANAGER, 2),
                                ("Документация", Role.EMPLOYEE, 5)]:
        Item.objects.create(plan=plan, title=title, role=role, offset=offset, critical=offset < 0)
    return users, department, plan


def case_values(users, department, plan):
    return {"employee": users[Role.EMPLOYEE], "manager": users[Role.MANAGER],
            "specialist": users[Role.IT], "department": department, "plan": plan,
            "position": "Инженер QA", "start": timezone.localdate() + timedelta(days=5)}


class OnboardingFlowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.users, cls.department, cls.plan = setup_scenario()

    def create_case(self):
        self.client.force_login(self.users[Role.HR])
        data = case_values(self.users, self.department, self.plan)
        result = self.client.post(reverse("new_case"), {
            field: value.pk if hasattr(value, "pk") else value for field, value in data.items()
        })
        case = Case.objects.get()
        self.assertRedirects(result, reverse("case", args=[case.pk]))
        return case

    def test_requires_login_and_csrf(self):
        bare = Client(enforce_csrf_checks=True)
        self.assertRedirects(bare.get(reverse("dashboard")), "/login/?next=/")
        bare.force_login(self.users[Role.HR])
        self.assertEqual(bare.post(reverse("new_case")).status_code, 403)

    def test_generation_is_idempotent(self):
        case = self.create_case()
        tasks = list(case.tasks.order_by("pk"))
        self.assertEqual(len(tasks), 5)
        for task in tasks:
            self.assertEqual(task.due, case.start + timedelta(days=task.item.offset))
            self.assertEqual(task.initial_due, task.due)
            self.assertEqual(task.assignee, self.users[task.item.role])
        self.assertEqual(generate(case.pk), 0)
        self.assertEqual(case.tasks.count(), 5)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Task.objects.create(case=case, item=tasks[0].item, assignee=tasks[0].assignee,
                                due=tasks[0].due, initial_due=tasks[0].due)

    def test_task_access_is_scoped_to_case_and_assignee(self):
        case = self.create_case()
        user_model = get_user_model()
        stranger = user_model.objects.create_user("other-manager")
        stranger.groups.add(Group.objects.get(name=Role.MANAGER))
        it_task = case.tasks.get(item__title="Оборудование")
        self.client.force_login(stranger)
        self.assertEqual(self.client.get(reverse("case", args=[case.pk])).status_code, 404)
        self.client.force_login(self.users[Role.EMPLOYEE])
        self.assertEqual(self.client.get(reverse("task", args=[it_task.pk])).status_code, 404)
        page = self.client.get(reverse("case", args=[case.pk]))
        self.assertContains(page, "Документация")
        self.assertNotContains(page, "Оборудование")
        self.assertEqual(self.client.get(reverse("report")).status_code, 404)

    def test_move_updates_open_tasks_and_records_changes(self):
        case = self.create_case()
        task = case.tasks.get(item__role=Role.HR)
        self.client.post(reverse("task", args=[task.pk]), {"status": "done", "minutes": 20})
        task.refresh_from_db()
        previous_due = task.due
        new_start = case.start + timedelta(days=2)
        result = self.client.post(reverse("case_action", args=[case.pk, "reschedule"]),
                                  {"start": new_start, "reason": "Проверка переноса"})
        self.assertRedirects(result, reverse("case", args=[case.pk]))
        task.refresh_from_db()
        self.assertEqual(task.due, previous_due)
        for open_task in case.tasks.exclude(pk=task.pk):
            self.assertEqual(open_task.due, new_start + timedelta(days=open_task.item.offset))
            self.assertEqual(open_task.initial_due, open_task.due - timedelta(days=2))
        event = case.events.get(kind=Event.Kind.MOVE)
        self.assertEqual(len(event.details["task_changes"]), 4)
        self.assertEqual(event.details["reason"], "Проверка переноса")

    def test_confirm_actual_start_and_reject_reschedule(self):
        case = self.create_case()
        actual = timezone.localtime() - timedelta(minutes=5)
        self.client.post(reverse("case_action", args=[case.pk, "confirm-start"]),
                         {"actual_start": actual.strftime("%Y-%m-%dT%H:%M")})
        case.refresh_from_db()
        self.assertIsNotNone(case.actual_start)
        self.client.post(reverse("case_action", args=[case.pk, "reschedule"]),
                         {"start": case.start + timedelta(days=2), "reason": "Поздний перенос"})
        self.assertFalse(case.events.filter(kind=Event.Kind.MOVE).exists())
        self.assertContains(self.client.get(reverse("report")), "Готовность к первому дню")

    def test_history_reconstructs_completion_before_reopening(self):
        case = self.create_case()
        task = case.tasks.get(item__role=Role.HR)
        path = reverse("task", args=[task.pk])
        self.client.post(path, {"status": "done", "minutes": 20})
        checkpoint = timezone.now()
        self.client.post(path, {"status": "active", "minutes": 20})
        task.refresh_from_db()
        task.status_history = list(task.events.order_by("created", "pk"))
        self.assertTrue(done_at(task, checkpoint))
        self.assertFalse(done_at(task, timezone.now()))

    def test_cancel_keeps_completed_task_and_blocks_edits(self):
        case = self.create_case()
        task = case.tasks.get(item__role=Role.HR)
        self.client.post(reverse("task", args=[task.pk]), {"status": "done", "minutes": 10})
        self.client.post(reverse("case_action", args=[case.pk, "cancel"]), {"reason": "Отказ от выхода"})
        case.refresh_from_db()
        self.assertTrue(case.cancelled)
        self.assertEqual(case.tasks.filter(status=Task.Status.CANCELLED).count(), 4)
        self.assertEqual(case.tasks.filter(status=Task.Status.DONE).count(), 1)
        self.assertEqual(self.client.post(reverse("task", args=[task.pk]),
                                          {"status": "active", "minutes": 0}).status_code, 404)

    def test_published_template_is_immutable_and_clone_can_publish(self):
        self.create_case()
        self.assertEqual(self.client.get(reverse("item", args=[self.plan.items.first().pk])).status_code, 404)
        clone_url = self.client.post(reverse("plan", args=[self.plan.pk]), {"action": "clone"}).url
        copy = Plan.objects.get(version=2)
        self.assertFalse(copy.published)
        self.assertEqual(copy.items.count(), self.plan.items.count())
        self.client.post(clone_url, {"action": "publish"})
        copy.refresh_from_db()
        self.assertTrue(copy.published)

    def test_empty_template_and_invalid_critical_offset(self):
        self.client.force_login(self.users[Role.HR])
        plan = Plan.objects.create(title="Черновик")
        path = reverse("plan", args=[plan.pk])
        self.client.post(path, {"action": "publish"})
        plan.refresh_from_db()
        self.assertFalse(plan.published)
        result = self.client.post(path, {"title": "Доступ", "role": Role.IT, "offset": 1, "critical": "on"})
        self.assertContains(result, "Критическое мероприятие должно завершиться до даты выхода")
        self.assertEqual(plan.items.count(), 0)

    @override_settings(DEMO_MODE=True)
    def test_demo_seed_can_be_run_twice(self):
        call_command("seed_demo", stdout=StringIO())
        call_command("seed_demo", stdout=StringIO())
        self.assertEqual(Case.objects.count(), 4)
        self.assertEqual(Task.objects.count(), 20)


@skipUnless(connection.vendor == "postgresql", "Uses PostgreSQL row locks")
class ConcurrentGenerationTests(TransactionTestCase):
    def test_parallel_generation_does_not_duplicate_tasks(self):
        users, department, plan = setup_scenario()
        case = Case.objects.create(coordinator=users[Role.HR], **case_values(users, department, plan))
        start = Barrier(2, timeout=5)

        def run():
            close_old_connections()
            try:
                start.wait()
                return generate(case.pk)
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(run) for _ in range(2)]
            self.assertEqual(sorted(job.result(timeout=15) for job in jobs), [0, 5])
        self.assertEqual(case.tasks.count(), 5)
