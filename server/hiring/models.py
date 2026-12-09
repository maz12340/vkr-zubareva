from django.conf import settings
from django.db import models
from django.utils import timezone

from portal.models import Department

from .process import CONTACTS, competition_deadline


class HiringCase(models.Model):
    class Staff(models.TextChoices):
        ADMIN = "admin", "Административный персонал"
        FACULTY = "faculty", "Профессорско-преподавательский состав"
        SCIENTIFIC = "scientific", "Научный сотрудник"
        TEACHER = "teacher", "Педагогический работник колледжа или лицея"

    class Employment(models.TextChoices):
        PRIMARY = "primary", "Основное место работы"
        EXTERNAL = "external", "Внешнее совместительство"

    class Coverage(models.TextChoices):
        STANDARD = "standard", "По перечню ФУ"
        NOT_REQUIRED = "not_required", "По должности не требуется"

    class Decision(models.TextChoices):
        PENDING = "pending", "На оформлении"
        PROCEED = "proceed", "Оформление согласовано"
        DECLINED = "declined", "Оформление прекращено"

    class Refusal(models.TextChoices):
        MEDICAL = "medical", "Медицинские противопоказания"
        DOCUMENTS = "documents", "Основание по результатам проверки документов"
        OTHER = "other", "Иное основание, оформленное УКО"

    employee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="hiring_cases")
    coordinator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="coordinated_hires")
    representative = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="represented_hires")
    academic_lead = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
                                      related_name="academic_hires", null=True, blank=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT)
    position = models.CharField(max_length=120)
    staff = models.CharField(max_length=10, choices=Staff.choices)
    employment = models.CharField(max_length=10, choices=Employment.choices)
    start = models.DateField()
    visit_from = models.DateField(null=True, blank=True)
    competition = models.DateField(null=True, blank=True)
    first_job = models.BooleanField(default=False)
    military = models.BooleanField(default=False)
    renamed = models.BooleanField(default=False)
    has_tax_certificate = models.BooleanField(default=False)
    has_awards = models.BooleanField(default=False)
    medical = models.CharField(max_length=16, choices=Coverage.choices, default=Coverage.STANDARD)
    psychiatric = models.CharField(max_length=16, choices=Coverage.choices, default=Coverage.STANDARD)
    criminal_record = models.CharField(max_length=16, choices=Coverage.choices, default=Coverage.STANDARD)
    created = models.DateTimeField(auto_now_add=True)
    process_version = models.PositiveSmallIntegerField(default=3, editable=False)
    access_from = models.DateTimeField(null=True, blank=True)
    decision = models.CharField(max_length=10, choices=Decision.choices, default=Decision.PENDING)
    decided_at = models.DateTimeField(null=True, blank=True)
    refusal_reason = models.CharField(max_length=10, choices=Refusal.choices, blank=True)

    @property
    def opened(self):
        return self.process_version == 1 or self.access_from is not None

    @property
    def declined(self):
        return self.decision == self.Decision.DECLINED

    @property
    def faculty_onboarding(self):
        return self.staff == self.Staff.FACULTY and self.process_version < 3

    @property
    def contract_deadline(self):
        if self.staff == self.Staff.FACULTY and self.process_version >= 3 and self.competition:
            return competition_deadline(self.competition)
        return None

    @property
    def name(self):
        return self.employee.get_full_name() or self.employee.username

    def __str__(self):
        return f"{self.name} · {self.position}"

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=(
                    (models.Q(staff="faculty", academic_lead__isnull=False)
                     & (models.Q(process_version__lt=3) | models.Q(competition__isnull=False))) |
                    models.Q(staff__in=["admin", "scientific", "teacher"], competition__isnull=True, academic_lead__isnull=True)
                ), name="hiring_staff_route",
            ),
            models.CheckConstraint(
                condition=models.Q(employment="primary") | models.Q(first_job=False, military=False),
                name="hiring_external_route",
            ),
        ]


class Stage(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Не начат"
        ACTIVE = "active", "В процессе"
        DONE = "done", "Завершён"

    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="stages")
    code = models.SlugField(max_length=32)
    title = models.CharField(max_length=140)
    instructions = models.TextField()
    position = models.PositiveSmallIntegerField()
    owner = models.CharField(max_length=24)
    due = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    completed = models.DateTimeField(null=True, blank=True)

    @property
    def overdue(self):
        return self.status != self.Status.DONE and self.due < timezone.localdate()

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["case", "code"], name="hiring_stage_code"),
            models.UniqueConstraint(fields=["case", "position"], name="hiring_stage_position"),
        ]


class Document(models.Model):
    class Status(models.TextChoices):
        MISSING = "missing", "Ожидается"
        SUBMITTED = "submitted", "На проверке"
        ACCEPTED = "accepted", "Проверен"
        RETURNED = "returned", "Требует исправления"

    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="documents")
    stage = models.ForeignKey(Stage, on_delete=models.CASCADE, related_name="documents")
    code = models.SlugField(max_length=35)
    title = models.CharField(max_length=180)
    required = models.BooleanField(default=True)
    owner = models.CharField(max_length=12, default="employee")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.MISSING)
    encrypted_file = models.BinaryField(null=True, editable=False)
    file_type = models.CharField(max_length=45, blank=True, editable=False)
    uploaded = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=220, blank=True)

    class Meta:
        ordering = ["stage__position", "pk"]
        constraints = [models.UniqueConstraint(fields=["case", "code"], name="hiring_document_code")]


class Visit(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Запрошен"
        CONFIRMED = "confirmed", "Подтверждён"
        DONE = "done", "Состоялся"
        CANCELLED = "cancelled", "Отменён"

    class Pass(models.TextChoices):
        NONE = "none", "Пропуск не нужен"
        REQUESTED = "requested", "Заявка на пропуск"
        READY = "ready", "Пропуск готов"

    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="visits")
    time = models.DateTimeField()
    location = models.CharField(max_length=180, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.REQUESTED)
    pass_status = models.CharField(max_length=12, choices=Pass.choices, default=Pass.NONE)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["case"], condition=models.Q(status__in=["requested", "confirmed"]),
                                    name="hiring_one_open_visit"),
            models.UniqueConstraint(fields=["time"], condition=models.Q(status="confirmed"),
                                    name="hiring_office_slot"),
        ]


class Meeting(models.Model):
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="hiring_meetings")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    title = models.CharField(max_length=120)
    time = models.DateTimeField()
    url = models.URLField(max_length=500)
    materials = models.URLField(max_length=500, blank=True)
    recording = models.URLField(max_length=500, blank=True)

    def __str__(self):
        return self.title


class Participation(models.Model):
    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="participations")
    meeting = models.ForeignKey(Meeting, on_delete=models.CASCADE, related_name="participations")
    registered = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["case", "meeting"], name="hiring_unique_registration"),
        ]


class Question(models.Model):
    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="questions")
    meeting = models.ForeignKey(Meeting, on_delete=models.CASCADE, related_name="questions")
    text = models.TextField(max_length=1000)
    answer = models.TextField(max_length=1500, blank=True)
    created = models.DateTimeField(auto_now_add=True)


class Notice(models.Model):
    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="notices")
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    key = models.CharField(max_length=120)
    text = models.CharField(max_length=220)
    created = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created"]
        constraints = [
            models.UniqueConstraint(fields=["case", "recipient", "key"], name="hiring_single_notice"),
        ]


class Audit(models.Model):
    case = models.ForeignKey(HiringCase, on_delete=models.CASCADE, related_name="audit")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    action = models.CharField(max_length=220)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created"]


class OfficeContact(models.Model):
    office = models.CharField(max_length=16, unique=True, choices=[
        (code, entry["title"]) for code, entry in CONTACTS.items()
    ])
    address = models.CharField("Адрес и кабинет", max_length=180, blank=True)
    telephone = models.CharField("Телефон", max_length=30, blank=True)
    hours = models.TextField("Часы приёма", max_length=380, blank=True)

    def __str__(self):
        return self.get_office_display()
