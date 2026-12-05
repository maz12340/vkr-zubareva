from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from .models import Case, Event, Role, Task


@transaction.atomic
def generate(case_id):
    case = Case.objects.select_for_update().get(pk=case_id)
    if case.cancelled:
        return 0
    users = {Role.HR: case.coordinator_id, Role.MANAGER: case.manager_id,
             Role.IT: case.specialist_id, Role.EMPLOYEE: case.employee_id}
    created = 0
    for item in case.plan.items.order_by("pk"):
        due = case.start + timedelta(days=item.offset)
        _, added = Task.objects.get_or_create(case=case, item=item, defaults={
            "assignee_id": users[item.role], "due": due, "initial_due": due,
        })
        created += added
    return created


def done_at(task, moment):
    # The first later event stores the state immediately before its update.
    for event in task.status_history:
        if event.created >= moment:
            old = event.details.get("old_completed")
            completed = parse_datetime(old) if old else None
            return completed is not None and completed < moment
    return task.completed is not None and task.completed < moment


def metrics(cases, today):
    due = []
    ready = []
    closed = []
    covered = expected = 0
    for case in cases:
        tasks = [task for task in case.tasks.all() if task.status != Task.Status.CANCELLED]
        due.extend(task for task in tasks if task.due < today)
        critical = [task for task in tasks if task.item.critical]
        expected_critical = sum(item.critical for item in case.plan.items.all())
        if case.actual_start and expected_critical:
            ready.append(len(critical) == expected_critical and all(done_at(task, case.actual_start) for task in critical))
        if tasks and all(task.completed for task in tasks):
            closed.append(sum(task.minutes for task in tasks if task.item.role != Role.EMPLOYEE))
        covered += sum(task.item.required for task in tasks)
        expected += sum(item.required for item in case.plan.items.all())
    timely = sum(bool(task.completed and timezone.localtime(task.completed).date() <= task.due) for task in due)
    return [(sum(ready), len(ready), 100), (sum(closed) / 60, len(closed), 1),
            (timely, len(due), 100), (covered, expected, 100)]
