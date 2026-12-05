from django.conf import settings
from django.db import models
from django.utils import timezone


class Role(models.TextChoices):
    HR = "hr", "HR"
    MANAGER = "manager", "Руководитель"
    IT = "it", "ИТ-специалист"
    EMPLOYEE = "employee", "Новый сотрудник"


class Department(models.Model):
    name = models.CharField("Название", max_length=120, unique=True)

    def __str__(self):
        return self.name


class Plan(models.Model):
    title = models.CharField(max_length=100)
    version = models.PositiveIntegerField(default=1)
    published = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["title", "version"], name="unique_plan_version")]

    def __str__(self):
        return f"{self.title} · v{self.version}"


class Item(models.Model):
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="items")
    title = models.CharField(max_length=160)
    role = models.CharField(max_length=12, choices=Role.choices)
    offset = models.SmallIntegerField(default=0)
    critical = models.BooleanField(default=False)
    required = models.BooleanField(default=True)
    instructions = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(offset__range=(-365, 365)), name="item_offset_range"),
            models.CheckConstraint(condition=models.Q(critical=False) | models.Q(offset__lt=0),
                                   name="critical_before_start"),
        ]


class Case(models.Model):
    employee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="employee_cases")
    manager = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="manager_cases")
    specialist = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="technical_cases")
    coordinator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="hr_cases")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT)
    department = models.ForeignKey(Department, on_delete=models.PROTECT)
    position = models.CharField(max_length=120)
    start = models.DateField()
    actual_start = models.DateTimeField(null=True, blank=True)
    cancelled = models.BooleanField(default=False)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["cancelled", "start"], name="case_status_start_idx")]

    @property
    def name(self):
        return self.employee.get_full_name() or self.employee.username

    @property
    def completion(self):
        tasks = [task for task in self.tasks.all() if task.status != Task.Status.CANCELLED]
        return round(sum(task.status == Task.Status.DONE for task in tasks) * 100 / len(tasks)) if tasks else 0


class Task(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "К выполнению"
        ACTIVE = "active", "В работе"
        DONE = "done", "Выполнена"
        CANCELLED = "cancelled", "Отменена"

    case = models.ForeignKey(Case, on_delete=models.CASCADE, related_name="tasks")
    item = models.ForeignKey(Item, on_delete=models.PROTECT)
    assignee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    due = models.DateField()
    initial_due = models.DateField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.OPEN)
    completed = models.DateTimeField(null=True, blank=True)
    minutes = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["case", "item"], name="unique_case_item"),
            models.CheckConstraint(
                condition=(models.Q(status="done", completed__isnull=False) |
                           (~models.Q(status="done") & models.Q(completed__isnull=True))),
                name="task_completion_matches_status",
            ),
        ]
        indexes = [models.Index(fields=["assignee", "status", "due"], name="task_assignee_due_idx")]

    @property
    def overdue(self):
        return self.status in {self.Status.OPEN, self.Status.ACTIVE} and self.due < timezone.localdate()


class Event(models.Model):
    class Kind(models.TextChoices):
        LEGACY = "legacy", "Ранее записанное событие"
        CREATE = "create", "Создание карточки"
        GENERATE = "generate", "Дополнение плана"
        TASK_STATUS = "task_status", "Изменение задачи"
        MOVE = "move", "Перенос выхода"
        CANCEL = "cancel", "Отмена выхода"
        START = "start", "Подтверждение выхода"

    case = models.ForeignKey(Case, on_delete=models.CASCADE, related_name="events")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    task = models.ForeignKey(Task, on_delete=models.CASCADE, null=True, blank=True, related_name="events")
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.LEGACY)
    details = models.JSONField(default=dict, blank=True)
    text = models.CharField(max_length=240)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["case", "created"], name="event_case_created_idx")]
