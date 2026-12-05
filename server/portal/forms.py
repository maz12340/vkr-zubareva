from datetime import date
from django import forms
from django.core.validators import MinValueValidator, MaxValueValidator
from django.contrib.auth import get_user_model
from django.utils import timezone
from .models import Case, Item, Plan, Role, Task


class StartDateField(forms.DateField):
    default_validators = [MinValueValidator(date(1900, 1, 1)), MaxValueValidator(date(2100, 12, 31))]

    def __init__(self):
        super().__init__(label="Дата выхода", widget=forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"))


class CaseForm(forms.ModelForm):
    start = StartDateField()

    class Meta:
        model = Case
        fields = ["employee", "position", "department", "start", "manager", "specialist", "plan"]
        labels = {"employee": "Сотрудник", "position": "Должность", "department": "Подразделение", "start": "Дата выхода",
                  "manager": "Руководитель", "specialist": "ИТ-специалист", "plan": "Шаблон"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field, role in (("employee", Role.EMPLOYEE), ("manager", Role.MANAGER), ("specialist", Role.IT)):
            self.fields[field].queryset = get_user_model().objects.filter(groups__name=role, is_active=True)
            self.fields[field].label_from_instance = lambda user: user.get_full_name() or user.username
        self.fields["plan"].queryset = Plan.objects.filter(published=True, items__isnull=False).distinct().order_by("title", "-version")


class PlanForm(forms.Form):
    title = forms.CharField(label="Название", max_length=100)


class ItemForm(forms.ModelForm):
    class Meta:
        model = Item
        fields = ["title", "role", "offset", "critical", "required", "instructions"]
        labels = {"title": "Мероприятие", "role": "Роль исполнителя", "offset": "Смещение от даты выхода, дней",
                  "critical": "Критично до выхода", "required": "Обязательное", "instructions": "Инструкция"}
        widgets = {"instructions": forms.Textarea(attrs={"rows": 2})}

    def clean(self):
        data = super().clean()
        offset = data.get("offset")
        if offset is not None and not -365 <= offset <= 365:
            self.add_error("offset", "Укажите смещение от −365 до 365 дней.")
        elif offset is not None and data.get("critical") and offset >= 0:
            self.add_error("offset", "Критическое мероприятие должно завершиться до даты выхода.")
        return data


class TaskForm(forms.Form):
    status = forms.ChoiceField(label="Статус", choices=Task.Status.choices[:3])
    minutes = forms.IntegerField(label="Активное время, мин", min_value=0, max_value=100000)


class RescheduleForm(forms.Form):
    start = StartDateField()
    reason = forms.CharField(label="Причина", max_length=110)


class ConfirmStartForm(forms.Form):
    actual_start = forms.DateTimeField(
        label="Фактическое начало работы",
        widget=forms.DateTimeInput(attrs={"type": "datetime-local"}, format="%Y-%m-%dT%H:%M"),
    )

    def clean_actual_start(self):
        value = self.cleaned_data["actual_start"]
        if value > timezone.now():
            raise forms.ValidationError("Фактический выход нельзя подтвердить будущим временем.")
        return value
