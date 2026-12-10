import uuid

from django.conf import settings
from django.db import models


class RouteType(models.TextChoices):
    FACULTY = "faculty", "ППС · приём по результатам конкурса"
    RESEARCH = "research", "Научный работник · приём по результатам конкурса"
    TEACHER = "teacher", "Педагогический работник · колледж или Лицей"
    ADMIN = "admin", "Административно-управленческий персонал"
    SUPPORT = "support", "Учебно-вспомогательный персонал"
    FACILITIES = "facilities", "Административно-хозяйственный состав"


class Sex(models.TextChoices):
    MALE = "M", "М"
    FEMALE = "F", "Ж"


class Employee(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="issued_employees"
    )
    full_name = models.CharField(max_length=150)
    department = models.CharField(max_length=150)
    route_type = models.CharField(max_length=12, choices=RouteType.choices)
    sex = models.CharField(max_length=1, choices=Sex.choices, default="")
    must_change_password = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "full_name"]
        permissions = [("issue_access", "Can issue employee access")]


class Status(models.TextChoices):
    WAITING = "waiting", "Ожидает выполнения предыдущего этапа"
    READY = "ready", "К выполнению"
    REVIEW = "review", "На проверке"
    RETURNED = "returned", "Возвращено"
    DONE = "done", "Выполнено"
    SKIPPED = "skipped", "Не требуется"


class Task(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="tasks")
    code = models.SlugField(max_length=24)
    position = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=150)
    description = models.TextField()
    status = models.CharField(max_length=8, choices=Status.choices)
    resources = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["employee", "code"], name="unique_employee_task"),
        ]
