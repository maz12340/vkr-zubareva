from django import forms
from django.contrib.auth.forms import PasswordChangeForm

from .models import Employee, Sex


class EmployeeForm(forms.ModelForm):
    submission_id = forms.UUIDField(widget=forms.HiddenInput)
    military_required = forms.ChoiceField(
        label="Воинский учёт",
        choices=[("", "Выберите вариант"), ("yes", "Требуется"), ("no", "Не требуется")],
        required=False,
    )

    class Meta:
        model = Employee
        fields = ["full_name", "department", "route_type", "sex", "military_required"]
        labels = {
            "full_name": "Фамилия, имя и отчество",
            "department": "Кафедра или подразделение",
            "route_type": "Категория и основание приёма",
            "sex": "Пол",
        }
        widgets = {
            "full_name": forms.TextInput(attrs={"placeholder": "Например, Анна Сергеевна Иванова"}),
            "department": forms.TextInput(attrs={"placeholder": "Например, кафедра экономики"}),
        }


    def clean(self):
        data = super().clean()
        sex = data.get("sex")
        military = data.get("military_required")
        if sex == Sex.MALE and not military:
            self.add_error("military_required", "Укажите, требуется ли воинский учёт.")
        data["military_required"] = sex == Sex.MALE and military == "yes"
        return data


class FirstPasswordForm(PasswordChangeForm):
    old_password = forms.CharField(
        label="Временный пароль",
        widget=forms.PasswordInput(attrs={"autocomplete": "current-password"}),
    )

    def clean(self):
        data = super().clean()
        if data.get("old_password") and data.get("old_password") == data.get("new_password2"):
            self.add_error("new_password2", "Новый пароль должен отличаться от временного.")
        return data
