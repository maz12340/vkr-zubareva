from datetime import date

from django import forms
from django.contrib.auth import get_user_model
from django.utils import timezone

from portal.models import Role

from .models import Document, HiringCase, Meeting, Stage, Visit
from .uploads import MAX_DOCUMENT_SIZE
from .process import ACADEMIC, month_deadline

DATE = {"type": "date"}
DATE_TIME = {"type": "datetime-local"}


class HiringForm(forms.ModelForm):
    class Meta:
        model = HiringCase
        fields = ["employee", "department", "position", "staff", "employment", "start", "visit_from", "representative",
                  "competition", "academic_lead", "first_job", "military", "renamed", "has_tax_certificate",
                  "has_awards", "medical", "psychiatric", "criminal_record"]
        labels = {
            "employee": "Сотрудник", "department": "Подразделение или кафедра", "position": "Должность",
            "staff": "Категория персонала", "employment": "Вид трудоустройства", "start": "Плановая дата выхода",
            "visit_from": "Визит в УКО возможен с", "representative": "Ответственный от подразделения или кафедры",
            "competition": "Дата успешного прохождения конкурса ППС", "academic_lead": "Ответственный по УМР",
            "first_job": "Первое трудоустройство", "military": "Требуется воинский учёт",
            "renamed": "В документах указана другая фамилия", "has_tax_certificate": "Есть свидетельство ИНН",
            "has_awards": "Есть государственные, правительственные или ведомственные награды",
            "medical": "Предварительный медосмотр", "psychiatric": "Психиатрическое освидетельствование",
            "criminal_record": "Справка о наличии или отсутствии судимости",
        }
        help_texts = {
            "competition": "Заполняется для ППС после прохождения конкурса.",
            "academic_lead": "Для ППС укажите заместителя заведующего кафедрой по УМР.",
            "military": "Используется в данном перечне для основного места работы.",
            "medical": "Применимость медицинских документов и справки о судимости УКО уточняет по должности.",
        }
        widgets = {
            "start": forms.DateInput(attrs=DATE),
            "visit_from": forms.DateInput(attrs=DATE),
            "competition": forms.DateInput(attrs=DATE),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field, role in (("employee", Role.EMPLOYEE), ("representative", Role.MANAGER), ("academic_lead", ACADEMIC)):
            self.fields[field].queryset = get_user_model().objects.filter(groups__name=role, is_active=True)
            self.fields[field].label_from_instance = lambda user: user.get_full_name() or user.username

    def clean(self):
        data = super().clean()
        start = data.get("start")
        competition = data.get("competition")
        if start and not date(1900, 1, 1) <= start <= date(2100, 12, 31):
            self.add_error("start", "Допустимы даты с 1900 по 2100 год.")
        if data.get("staff") == HiringCase.Staff.FACULTY:
            if not competition:
                self.add_error("competition", "Укажите дату прохождения конкурса для ППС.")
            elif competition.year > 2100 or competition > timezone.localdate() or (start and competition > start):
                self.add_error("competition", "Дата конкурса не должна быть в будущем или после даты выхода.")
            if start and competition and competition.year <= 2100 and start > month_deadline(competition):
                self.add_error("start", "Плановая дата приёма ППС должна быть в пределах календарного месяца после конкурса.")
            if not data.get("academic_lead"):
                self.add_error("academic_lead", "Назначьте ответственного по УМР.")
        else:
            data["competition"] = data["academic_lead"] = None
        if data.get("employment") == HiringCase.Employment.EXTERNAL:
            data["first_job"] = data["military"] = False
        if start and data.get("visit_from") and data["visit_from"] > start:
            self.add_error("visit_from", "Первый визит должен быть до даты выхода или в день выхода.")
        return data


class StageForm(forms.Form):
    status = forms.ChoiceField(label="Статус", choices=Stage.Status.choices)
    due = forms.DateField(label="Контрольный срок", widget=forms.DateInput(attrs=DATE))
    completed = forms.DateTimeField(label="Фактические дата и время завершения", required=False,
                                    widget=forms.DateTimeInput(attrs=DATE_TIME),
                                    help_text="Для завершённого этапа. Если пусто, сохраняется текущее время.")

    def clean(self):
        data = super().clean()
        completed = data.get("completed")
        if completed and (completed > timezone.now() or data.get("status") != Stage.Status.DONE):
            self.add_error("completed", "Укажите прошедшее время для завершённого этапа.")
        return data


class DocumentReview(forms.Form):
    status = forms.ChoiceField(label="Результат", choices=[
        (Document.Status.ACCEPTED, "Проверен или выдан лично"),
        (Document.Status.RETURNED, "Требует исправления"),
    ])
    note = forms.CharField(label="Комментарий без персональных данных", required=False, max_length=220)

    def clean(self):
        data = super().clean()
        if data.get("status") == Document.Status.RETURNED and not data.get("note", "").strip():
            self.add_error("note", "Укажите, что требуется исправить.")
        return data


class UploadForm(forms.Form):
    file = forms.FileField(label="PDF, JPEG или PNG, до 5 МБ",
                           widget=forms.ClearableFileInput(attrs={"accept": "application/pdf,image/jpeg,image/png"}))

    def clean_file(self):
        file = self.cleaned_data["file"]
        if file.size > MAX_DOCUMENT_SIZE:
            raise forms.ValidationError("Размер файла превышает 5 МБ.")
        head = file.read(12)
        file.seek(0)
        if head.startswith(b"%PDF-"):
            self.file_type = "application/pdf"
        elif head.startswith(b"\xff\xd8\xff"):
            self.file_type = "image/jpeg"
        elif head.startswith(b"\x89PNG\r\n\x1a\n"):
            self.file_type = "image/png"
        else:
            raise forms.ValidationError("Загрузите файл PDF, JPEG или PNG.")
        return file


class VisitRequestForm(forms.Form):
    time = forms.DateTimeField(label="Желаемые дата и время", widget=forms.DateTimeInput(attrs=DATE_TIME))
    needs_pass = forms.BooleanField(label="Нужен пропуск для визита", required=False)


class VisitReviewForm(forms.Form):
    time = forms.DateTimeField(label="Дата и время", widget=forms.DateTimeInput(format="%Y-%m-%dT%H:%M", attrs=DATE_TIME))
    location = forms.CharField(label="Место визита", max_length=180, required=False)
    status = forms.ChoiceField(label="Статус визита", choices=Visit.Status.choices)
    pass_status = forms.ChoiceField(label="Пропуск", choices=Visit.Pass.choices)


class MeetingForm(forms.ModelForm):
    class Meta:
        model = Meeting
        fields = ["title", "time", "url", "materials", "recording"]
        widgets = {"time": forms.DateTimeInput(format="%Y-%m-%dT%H:%M", attrs=DATE_TIME)}
        labels = {"title": "Название", "time": "Дата и время", "url": "Ссылка на встречу",
                  "materials": "Ссылка на материалы", "recording": "Ссылка на запись"}

    def clean(self):
        data = super().clean()
        for field in ("url", "materials", "recording"):
            if data.get(field) and not data[field].lower().startswith("https://"):
                self.add_error(field, "Введите ссылку HTTPS.")
        return data


class QuestionForm(forms.Form):
    text = forms.CharField(label="Вопрос", max_length=1000, widget=forms.Textarea(attrs={"rows": 3}))


class AnswerForm(forms.Form):
    answer = forms.CharField(label="Ответ", max_length=1500, widget=forms.Textarea(attrs={"rows": 3}))


class RefusalForm(forms.Form):
    reason = forms.ChoiceField(label="Категория основания", choices=HiringCase.Refusal.choices)
    confirmed = forms.BooleanField(label="Решение принято и оформлено УКО")
