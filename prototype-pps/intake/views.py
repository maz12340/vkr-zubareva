import secrets
import uuid

from django.contrib.auth import get_user_model, update_session_auth_hash
from django.contrib.auth.decorators import login_required, permission_required
from django.core.exceptions import PermissionDenied
from django.db import IntegrityError, transaction
from django.shortcuts import redirect, render
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_safe

from .checklists import create_checklist
from .forms import EmployeeForm, FirstPasswordForm
from .models import Employee, Status

HR_PERMISSION = "intake.issue_access"


def employee_for(user):
    try:
        return user.employee
    except Employee.DoesNotExist:
        raise PermissionDenied from None


@login_required
@require_safe
def home(request):
    if request.user.has_perm(HR_PERMISSION):
        return redirect("hr")
    return redirect("checklist")


@login_required
@permission_required(HR_PERMISSION, raise_exception=True)
@never_cache
@require_safe
def hr(request):
    employees = Employee.objects.select_related("user")
    return render(request, "intake/hr.html", {"employees": employees})


@login_required
@permission_required(HR_PERMISSION, raise_exception=True)
@never_cache
@require_http_methods(["GET", "POST"])
def issue_access(request):
    if request.method == "GET":
        form = EmployeeForm(initial={"submission_id": uuid.uuid4()})
    else:
        form = EmployeeForm(request.POST)
        if form.is_valid():
            employee = form.save(commit=False)
            employee.pk = form.cleaned_data["submission_id"]
            employee.issued_by = request.user
            if Employee.objects.filter(pk=employee.pk).exists():
                return redirect("hr")
            password = secrets.token_urlsafe(16)
            try:
                with transaction.atomic():
                    employee.user = get_user_model().objects.create_user(
                        username=f"fu-{employee.pk.hex[:16]}", password=password,
                    )
                    employee.save(force_insert=True)
                    create_checklist(employee, form.cleaned_data["military_required"])
            except IntegrityError:
                if Employee.objects.filter(pk=employee.pk).exists():
                    return redirect("hr")
                raise
            return render(request, "intake/issued.html", {"employee": employee, "password": password})
    return render(request, "intake/issue.html", {"form": form})


@login_required
@never_cache
@require_http_methods(["GET", "POST"])
def first_password(request):
    employee = employee_for(request.user)
    if not employee.must_change_password:
        return redirect("checklist")

    form = FirstPasswordForm(request.user, request.POST if request.method == "POST" else None)
    if request.method == "POST" and form.is_valid():
        with transaction.atomic():
            user = form.save()
            employee.must_change_password = False
            employee.save(update_fields=["must_change_password"])
        update_session_auth_hash(request, user)
        return redirect("checklist")
    return render(request, "intake/password.html", {"form": form})


@login_required
@never_cache
@require_safe
def checklist(request):
    employee = employee_for(request.user)
    if employee.must_change_password:
        return redirect("first_password")
    tasks = list(employee.tasks.all())
    required = [task for task in tasks if task.status != Status.SKIPPED]
    completed = sum(task.status == Status.DONE for task in required)
    return render(request, "intake/checklist.html", {
        "employee": employee,
        "tasks": tasks,
        "current": next((task for task in tasks if task.status == Status.READY), None),
        "completed": completed,
        "total": len(required),
    })
