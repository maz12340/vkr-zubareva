from datetime import timedelta
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.db.models import Prefetch, Q
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.views.decorators.http import require_http_methods, require_POST
from .forms import CaseForm, ConfirmStartForm, ItemForm, PlanForm, RescheduleForm, TaskForm
from .models import Case, Event, Item, Plan, Role, Task
from .services import generate, metrics


def role_of(user):
    roles = list(user.groups.filter(name__in=Role.values).values_list("name", flat=True)[:2])
    return roles[0] if len(roles) == 1 else ""


def visible(user, role):
    query = Case.objects.select_related("employee", "manager", "specialist", "plan", "department")
    if role == Role.HR:
        return query
    field = {Role.EMPLOYEE: "employee", Role.MANAGER: "manager", Role.IT: "specialist"}.get(role)
    return query.filter(**{field: user}) if field else query.none()


def render_page(request, template, **context):
    role = role_of(request.user)
    return render(request, f"portal/{template}.html", {
        "role": role, "role_label": Role(role).label if role else "", **context,
    })


@login_required
def dashboard(request):
    role = role_of(request.user)
    base = visible(request.user, role)
    active = base.filter(cancelled=False)
    tasks = Task.objects.filter(case__in=active)
    if role in [Role.EMPLOYEE, Role.IT]:
        tasks = tasks.filter(assignee=request.user)
    today = timezone.localdate()
    cases = base.prefetch_related("tasks").order_by("start", "pk")
    term = request.GET.get("q", "").strip()
    if term:
        cases = cases.filter(Q(employee__first_name__icontains=term) |
                             Q(employee__last_name__icontains=term) |
                             Q(position__icontains=term) | Q(department__name__icontains=term))
    status = request.GET.get("status", "")
    if status == "active":
        cases = cases.filter(cancelled=False)
    elif status == "cancelled":
        cases = cases.filter(cancelled=True)
    stats = [
        ("Сотрудники в процессе", active.exclude(tasks__isnull=True).filter(
            tasks__status__in=[Task.Status.OPEN, Task.Status.ACTIVE]).distinct().count()),
        ("Выходы за 7 дней", active.filter(start__range=(today, today + timedelta(days=6))).count()),
        ("Просроченные задачи", tasks.filter(due__lt=today, status__in=[Task.Status.OPEN, Task.Status.ACTIVE]).count()),
        ("Выполненные задачи", tasks.filter(status=Task.Status.DONE).count()),
    ]
    upcoming = tasks.filter(status__in=[Task.Status.OPEN, Task.Status.ACTIVE]).select_related(
        "item", "case__employee").order_by("due", "pk")[:4]
    return render_page(request, "dashboard", cases=cases, q=term, status=status, stats=stats, upcoming=upcoming)


@login_required
@require_http_methods(["GET", "POST"])
def new_case(request):
    if role_of(request.user) != Role.HR:
        raise Http404
    form = CaseForm(request.POST if request.method == "POST" else None)
    if request.method == "POST" and form.is_valid():
        with transaction.atomic():
            case = form.save(commit=False)
            case.coordinator = request.user
            case.plan = get_object_or_404(Plan.objects.select_for_update(), pk=case.plan_id, published=True)
            case.save()
            count = generate(case.pk)
            Event.objects.create(case=case, actor=request.user, kind=Event.Kind.CREATE,
                                 details={"task_count": count, "plan_id": case.plan_id},
                                 text=f"Карточка создана. Сформировано задач: {count}.")
        messages.success(request, f"Карточка создана. Задач в плане: {count}.")
        return redirect("case", pk=case.pk)
    return render_page(request, "form", title="Новый онбординг", form=form, submit="Создать карточку")


@login_required
def case_detail(request, pk):
    role = role_of(request.user)
    case = get_object_or_404(visible(request.user, role), pk=pk)
    tasks = case.tasks.select_related("item", "assignee").order_by("due", "pk")
    if role in [Role.IT, Role.EMPLOYEE]:
        tasks = tasks.filter(assignee=request.user)
    return render_page(request, "case", case=case, tasks=tasks,
                       events=case.events.select_related("actor").order_by("-created") if role in [Role.HR, Role.MANAGER] else [],
                       reschedule=RescheduleForm(initial={"start": case.start}),
                       confirm_start=ConfirmStartForm())


@login_required
@require_http_methods(["GET", "POST"])
def change_task(request, pk):
    access = visible(request.user, role_of(request.user))
    task = get_object_or_404(Task.objects.select_related("case", "item"), pk=pk, assignee=request.user, case__in=access)
    if task.case.cancelled or task.status == Task.Status.CANCELLED:
        raise Http404
    form = TaskForm(request.POST if request.method == "POST" else None,
                    initial={"status": task.status, "minutes": task.minutes})
    if request.method == "POST" and form.is_valid():
        with transaction.atomic():
            case = get_object_or_404(Case.objects.select_for_update(), pk=task.case_id, cancelled=False)
            task = get_object_or_404(Task.objects.select_for_update().select_related("item"),
                                     pk=pk, case=case, assignee=request.user)
            if task.status == Task.Status.CANCELLED:
                raise Http404
            status = form.cleaned_data["status"]
            minutes = form.cleaned_data["minutes"]
            old = {"old_status": task.status, "old_minutes": task.minutes,
                   "old_completed": task.completed.isoformat() if task.completed else None}
            if status == task.status and minutes == task.minutes:
                return redirect("case", pk=case.pk)
            task.completed = (task.completed or timezone.now()) if status == Task.Status.DONE else None
            task.status = status
            task.minutes = minutes
            task.save(update_fields=["completed", "status", "minutes"])
            Event.objects.create(case=case, task=task, actor=request.user, kind=Event.Kind.TASK_STATUS,
                                 details={**old, "status": status, "minutes": minutes,
                                          "completed": task.completed.isoformat() if task.completed else None},
                                 text=f"{task.item.title} — {task.get_status_display()}.")
        messages.success(request, "Задача обновлена.")
        return redirect("case", pk=task.case_id)
    return render_page(request, "form", title=task.item.title, form=form, submit="Сохранить",
                       description=task.item.instructions, case=task.case)


@login_required
@require_POST
@transaction.atomic
def case_action(request, pk, action):
    role = role_of(request.user)
    if role not in [Role.HR, Role.MANAGER]:
        raise Http404
    access = visible(request.user, role).values("pk")
    case = get_object_or_404(Case.objects.select_for_update().filter(pk__in=access), pk=pk, cancelled=False)
    if action == "regenerate" and role == Role.HR:
        count = generate(case.pk)
        Event.objects.create(case=case, actor=request.user, kind=Event.Kind.GENERATE,
                             details={"added": count}, text=f"План проверен. Добавлено задач: {count}.")
        messages.success(request, f"Добавлено задач: {count}. Существующие задачи сохранены.")
        return redirect("case", pk=pk)
    if action == "cancel":
        reason = request.POST.get("reason", "").strip()
        if not reason or len(reason) > 110:
            messages.error(request, "Укажите причину отмены длиной до 110 символов.")
            return redirect("case", pk=pk)
        case.cancelled = True
        case.save(update_fields=["cancelled"])
        affected = case.tasks.exclude(status=Task.Status.DONE).update(status=Task.Status.CANCELLED)
        event = f"Онбординг отменён. Причина — {reason}"
        kind = Event.Kind.CANCEL
        details = {"reason": reason, "affected": affected}
    elif action == "reschedule":
        form = RescheduleForm(request.POST)
        if case.actual_start or not form.is_valid():
            messages.error(request, "Перенос возможен до подтверждения фактического выхода. Проверьте дату и причину.")
            return redirect("case", pk=pk)
        previous = case.start
        case.start = form.cleaned_data["start"]
        if previous == case.start:
            messages.info(request, "Дата выхода осталась прежней.")
            return redirect("case", pk=pk)
        case.save(update_fields=["start"])
        changes = []
        for task in case.tasks.filter(status__in=[Task.Status.OPEN, Task.Status.ACTIVE]).select_related("item"):
            due = case.start + timedelta(days=task.item.offset)
            changes.append({"id": task.pk, "previous": task.due.isoformat(), "current": due.isoformat()})
            task.due = due
            task.save(update_fields=["due"])
        reason = form.cleaned_data["reason"]
        event = f"Дата выхода изменена с {previous:%d.%m.%Y} на {case.start:%d.%m.%Y}. Причина — {reason}"
        kind = Event.Kind.MOVE
        details = {"reason": reason, "previous_start": previous.isoformat(), "new_start": case.start.isoformat(),
                   "task_changes": changes}
    elif action == "confirm-start":
        form = ConfirmStartForm(request.POST)
        if case.actual_start or not form.is_valid():
            messages.error(request, "Укажите фактические дату и время выхода. Повторное подтверждение недоступно.")
            return redirect("case", pk=pk)
        case.actual_start = form.cleaned_data["actual_start"]
        case.save(update_fields=["actual_start"])
        event = f"Выход подтверждён: {timezone.localtime(case.actual_start):%d.%m.%Y %H:%M}."
        kind = Event.Kind.START
        details = {"actual_start": case.actual_start.isoformat()}
    else:
        raise Http404
    Event.objects.create(case=case, actor=request.user, kind=kind, text=event, details=details)
    messages.success(request, event)
    return redirect("case", pk=pk)


@login_required
@require_http_methods(["GET", "POST"])
def plans(request):
    if role_of(request.user) != Role.HR:
        raise Http404
    form = PlanForm(request.POST if request.method == "POST" else None)
    if request.method == "POST" and form.is_valid():
        try:
            plan = Plan.objects.create(title=form.cleaned_data["title"])
        except IntegrityError:
            form.add_error("title", "Шаблон с этим названием уже существует.")
        else:
            return redirect("plan", pk=plan.pk)
    return render_page(request, "plans", plans=Plan.objects.prefetch_related("items").order_by("title", "-version"), form=form)


@login_required
@require_http_methods(["GET", "POST"])
def plan_detail(request, pk):
    if role_of(request.user) != Role.HR:
        raise Http404
    plan = get_object_or_404(Plan, pk=pk)
    locked = plan.published
    form = ItemForm(request.POST if request.method == "POST" else None)
    if request.method == "POST":
        action = request.POST.get("action")
        try:
            with transaction.atomic():
                if action == "clone":
                    versions = list(Plan.objects.select_for_update().filter(title=plan.title).order_by("version"))
                    clone = Plan.objects.create(title=plan.title, version=versions[-1].version + 1)
                    Item.objects.bulk_create([
                        Item(plan=clone, title=item.title, role=item.role, offset=item.offset,
                             critical=item.critical, required=item.required, instructions=item.instructions)
                        for item in plan.items.order_by("pk")
                    ])
                    return redirect("plan", pk=clone.pk)
                plan = get_object_or_404(Plan.objects.select_for_update(), pk=pk, published=False)
                if action == "publish":
                    if not plan.items.exists():
                        messages.error(request, "Добавьте хотя бы одно мероприятие.")
                    else:
                        plan.published = True
                        plan.save(update_fields=["published"])
                        messages.success(request, "Версия опубликована и доступна для новых карточек.")
                    return redirect("plan", pk=pk)
                if form.is_valid():
                    item = form.save(commit=False)
                    item.plan = plan
                    item.save()
                    return redirect("plan", pk=pk)
        except IntegrityError:
            if action != "clone":
                raise
            messages.error(request, "Версию уже создали параллельно. Повторите копирование.")
            return redirect("plan", pk=pk)
    return render_page(request, "plan", plan=plan, form=form, locked=locked)


@login_required
@require_http_methods(["GET", "POST"])
def edit_item(request, pk):
    if role_of(request.user) != Role.HR:
        raise Http404
    item = get_object_or_404(Item.objects.select_related("plan"), pk=pk)
    if item.plan.published:
        raise Http404
    form = ItemForm(request.POST if request.method == "POST" else None, instance=item)
    if request.method == "POST" and form.is_valid():
        with transaction.atomic():
            get_object_or_404(Plan.objects.select_for_update(), pk=item.plan_id, published=False)
            form.save()
        return redirect("plan", pk=item.plan_id)
    return render_page(request, "form", title="Изменить мероприятие", form=form,
                       submit="Сохранить", plan=item.plan)


@login_required
def report(request):
    role = role_of(request.user)
    if role not in [Role.HR, Role.MANAGER]:
        raise Http404
    status_events = Event.objects.filter(kind=Event.Kind.TASK_STATUS).order_by("created", "pk")
    task_data = Task.objects.select_related("item").prefetch_related(
        Prefetch("events", queryset=status_events, to_attr="status_history")
    )
    cases = visible(request.user, role).filter(cancelled=False).prefetch_related(
        "plan__items", Prefetch("tasks", queryset=task_data))
    try:
        raw_start = request.GET.get("from", "")
        raw_end = request.GET.get("to", "")
        start = parse_date(raw_start)
        end = parse_date(raw_end)
        if (raw_start and not start) or (raw_end and not end) or (start and end and start > end):
            raise ValueError
    except ValueError:
        start = end = None
        messages.error(request, "Проверьте границы периода.")
    if start:
        cases = cases.filter(start__gte=start)
    if end:
        cases = cases.filter(start__lte=end)
    titles = ["Готовность к первому дню", "Трудоёмкость сопровождения",
              "Задачи, выполненные в срок", "Полнота обязательных мероприятий"]
    formulas = ["Готовые сотрудники / подтверждённые выходы с критическими задачами",
                "Часы HR, руководителей и ИТ / завершённые случаи",
                "Задачи в срок / задачи с истекшим сроком",
                "Обязательные задачи в плане / обязательные мероприятия в шаблоне"]
    rows = []
    for title, formula, (top, bottom, scale) in zip(titles, formulas, metrics(cases, timezone.localdate())):
        rows.append({"title": title, "formula": formula, "top": top, "bottom": bottom,
                     "value": round(top * scale / bottom, 1) if bottom else None,
                     "unit": "%" if scale == 100 else "чел.-ч"})
    return render_page(request, "report", rows=rows, start=start, end=end, count=len(cases))
