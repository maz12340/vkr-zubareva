import csv
from collections import Counter
from datetime import timedelta

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.db.models import Prefetch, Q
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.views.decorators.http import require_http_methods, require_POST

from portal.models import Role

from .forms import (
    AnswerForm, DocumentReview, HiringForm, MeetingForm, QuestionForm, RefusalForm, StageForm, UploadForm, VisitRequestForm,
    VisitReviewForm,
)
from .blank_forms import BLANK_DIR, FORMS
from .models import Document, HiringCase, Meeting, Notice, OfficeContact, Participation, Question, Stage, Visit
from .process import ACADEMIC, BRIEFING_CODES, CONTACTS, FACULTY_EXCLUDED_STAGES, FU_DOCUMENTS, FU_GUIDE, MILITARY, TEAM_LABELS, briefing_deadline
from .workflow import (
    available_stages, generate, notify, record, remind, role_of, route_stages, stage_available, stage_recipients,
    visible_cases,
)

ROLE_LABELS = {
    Role.HR: "Управление кадрового обеспечения",
    Role.MANAGER: "Подразделение / кафедра",
    Role.EMPLOYEE: "Новый сотрудник",
    ACADEMIC: "Заместитель заведующего кафедрой по УМР",
    **TEAM_LABELS,
}
METHODS = ["GET", "POST"]


def page(request, template, **data):
    role = role_of(request.user) if request.user.is_authenticated else ""
    return render(request, f"hiring/{template}.html",
                  {"role": role, "role_label": ROLE_LABELS.get(role, ""), "source_url": FU_DOCUMENTS, **data})


def form_page(request, title, form, case=None, **data):
    return page(request, "form", title=title, form=form, case=case, **data)


def case_for(request, pk, *, lock=False):
    role = role_of(request.user)
    accessible = visible_cases(request.user, role)
    if lock:
        accessible = HiringCase.objects.select_for_update().filter(pk__in=accessible.values("pk"))
    case = get_object_or_404(accessible, pk=pk)
    if lock and case.declined:
        raise Http404
    return case, role


def save_condition(request, form):
    return request.method == "POST" and form.is_valid()


def counters(case, role=None):
    stages = route_stages(case)
    active = available_stages(case, stages)
    if role in TEAM_LABELS:
        stages = [stage for stage in stages if stage.owner == role]
        active = [stage for stage in active if stage.owner == role]
    done = sum(stage.status == Stage.Status.DONE for stage in stages)
    return done, len(stages), active[0] if active else None


def directory():
    entries = {code: data.copy() for code, data in CONTACTS.items()}
    for office in OfficeContact.objects.all():
        entry = entries[office.office]
        if office.address:
            entry["location"] = office.address
        if office.telephone:
            entry["phone"] = office.telephone
            entry["tel"] = "".join(char for char in office.telephone if char.isdigit() or char == "+")
        if office.hours:
            entry["custom_hours"] = office.hours
    return entries


def contacts(request):
    return page(request, "contacts", offices=directory().values(), guide_url=FU_GUIDE)


def application_form(request):
    selected = request.GET.get("staff")
    if selected not in HiringCase.Staff.values:
        selected = None
    applications = {code: FORMS[code] for code in HiringCase.Staff.values}
    supporting_forms = {code: form for code, form in FORMS.items() if code not in applications}
    return page(request, "application", applications=applications.items(),
                supporting_forms=supporting_forms.items(), selected=selected, guide_url=FU_GUIDE)


def blank_file(request, code):
    if code not in FORMS:
        raise Http404
    _, filename, _ = FORMS[code]
    path = BLANK_DIR / filename
    return FileResponse(path.open("rb"), as_attachment=True, filename=filename)


@login_required
def briefing_form(request, pk):
    case, role = case_for(request, pk)
    if role not in (Role.EMPLOYEE, Role.HR) or case.declined or case.process_version == 1:
        raise Http404
    offices = directory()
    return page(request, "briefing_form", case=case, briefings=[
        office for code, office in offices.items() if code in BRIEFING_CODES
    ])


@login_required
def index(request):
    role = role_of(request.user)
    if not role:
        return redirect("dashboard")
    remind(request.user)
    cases = visible_cases(request.user, role).prefetch_related("stages").order_by("start", "pk")
    term = request.GET.get("q", "").strip()
    if term:
        cases = cases.filter(Q(employee__first_name__icontains=term) | Q(employee__last_name__icontains=term)
                             | Q(department__name__icontains=term) | Q(position__icontains=term))
    staff = request.GET.get("staff", "")
    if staff in HiringCase.Staff.values:
        cases = cases.filter(staff=staff)
    all_rows = [(case, *counters(case, role)) for case in cases]
    state = request.GET.get("state", "")
    rows = [row for row in all_rows if row[-1] and row[-1].code in {"documents", "visit"}] if state == "ready" else all_rows
    stats = (
        (len(all_rows), "Карточки"),
        (sum(not case.declined and current is None for case, _, _, current in all_rows), "Оформление завершено"),
        (sum(bool(current and current.overdue) for _, _, _, current in all_rows), "Текущий этап просрочен"),
        (sum(bool(current and current.code in {"documents", "visit"}) for _, _, _, current in all_rows), "Готовы к оформлению в УКО"),
    )
    return page(request, "index", rows=rows, stats=stats, term=term, staff=staff, state=state, staff_choices=HiringCase.Staff.choices)


@login_required
@require_http_methods(METHODS)
def new(request):
    if role_of(request.user) != Role.HR:
        raise Http404
    form = HiringForm(request.POST if request.method == "POST" else None)
    if save_condition(request, form):
        with transaction.atomic():
            case = form.save(commit=False)
            case.coordinator = request.user
            case.save()
            generate(case)
            action = ("Создана карточка онбординга принятого преподавателя." if case.faculty_onboarding
                      else "Создана карточка и сформирован маршрут.")
            record(case, request.user, action)
            for recipient in [case.employee, case.representative]:
                notify(case, recipient, "created", "Назначен маршрут приёма на работу.")
        return redirect("hiring:case", pk=case.pk)
    return form_page(request, "Новая карточка оформления", form, description=(
        "Выберите категорию и вид трудоустройства. Для ППС укажите дату завершения конкурса."))


def accessible_documents(case, role):
    query = case.documents.defer("encrypted_file")
    if case.faculty_onboarding:
        query = query.exclude(stage__code__in=FACULTY_EXCLUDED_STAGES)
    if role == Role.MANAGER:
        return query.filter(owner=Role.MANAGER)
    if role not in (Role.HR, Role.EMPLOYEE):
        return query.none()
    return query


def can_upload(document, role):
    return role == document.owner and document.status in (Document.Status.MISSING, Document.Status.RETURNED)


def can_review(document, role):
    return role == Role.HR or (role == Role.MANAGER and document.owner == Role.MANAGER)


def cipher(request):
    if settings.DEMO_MODE or not request.is_secure() or not settings.HIRING_DOCUMENT_KEY:
        return None
    try:
        return Fernet(settings.HIRING_DOCUMENT_KEY.encode())
    except (ValueError, TypeError):
        return None


@login_required
def detail(request, pk):
    case, role = case_for(request, pk)
    if role in TEAM_LABELS:
        stage = get_object_or_404(case.stages, owner=role)
        return page(request, "team", case=case, stage=stage, office=directory().get(stage.code))
    done, total, current = counters(case)
    stages = route_stages(case)
    available = {stage.pk for stage in available_stages(case, stages)}
    offices = directory()
    for stage in stages:
        stage.available = stage.pk in available
        stage.owner_label = ROLE_LABELS.get(stage.owner, "")
        stage.office = offices.get(stage.code)
    files_enabled = cipher(request) is not None
    documents = [(d, files_enabled and not case.declined and can_upload(d, role),
                  not case.declined and can_review(d, role), case.staff if d.code == "signed_application"
                  else d.code if d.code in FORMS else "")
                 for d in accessible_documents(case, role)]
    meetings = []
    if case.staff == HiringCase.Staff.FACULTY and not case.declined:
        query = Meeting.objects.filter(department=case.department).order_by("time")
        participation = case.participations.values_list("meeting_id", flat=True)
        for meeting in query.prefetch_related(Prefetch("questions", queryset=case.questions.all(), to_attr="case_questions")):
            meetings.append((meeting, meeting.pk in participation, meeting.time > timezone.now()))
    visits = case.visits.order_by("-time") if role in (Role.HR, Role.EMPLOYEE) else []
    eligible_visit = role == Role.EMPLOYEE and can_request_visit(case)
    events = case.audit.select_related("actor")[:25] if role == Role.HR else []
    personal_actions = [stage for stage in stages if stage.available and stage.code in
                        {"visit", "medical", "military", "campus", "payroll", "meeting", *BRIEFING_CODES}]
    contract = next((stage for stage in stages if stage.code == "contract"), None)
    contract_late = (case.contract_deadline and not case.declined and contract and
                     (timezone.localdate(contract.completed) if contract.completed else timezone.localdate())
                     > case.contract_deadline)
    return page(request, "detail", case=case, contract_late=contract_late, done=done, total=total, current=current, documents=documents,
                files_enabled=files_enabled, visits=visits, eligible_visit=eligible_visit, personal_actions=personal_actions,
                meetings=meetings, events=events, stages=stages, academic_role=ACADEMIC,
                can_decline=role == Role.HR and not case.faculty_onboarding and not case.declined and not any(
                    stage.code == "contract" and stage.status == Stage.Status.DONE for stage in stages),
                briefing_due=briefing_deadline(timezone.localdate(case.access_from)) if case.access_from else None,
                uko=offices["uko"])


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def update_stage(request, pk, stage_id):
    case, role = case_for(request, pk, lock=request.method == "POST")
    stage = next((stage for stage in route_stages(case) if stage.pk == stage_id and stage.owner == role), None)
    if stage is None:
        raise Http404
    if case.declined or stage.status == Stage.Status.DONE:
        return redirect("hiring:case", pk=pk)
    form = StageForm(request.POST if request.method == "POST" else None,
                     initial={"status": stage.status, "due": stage.due})
    training_due = (briefing_deadline(timezone.localdate(case.access_from))
                    if case.access_from and stage.code in BRIEFING_CODES else None)
    if role in TEAM_LABELS or training_due or (case.contract_deadline and stage.code == "contract"):
        form.fields["due"].disabled = True
    if role == MILITARY:
        form.fields["status"].choices = [(Stage.Status.DONE, "Явка подтверждена")]
        form.initial["status"] = Stage.Status.DONE
    if save_condition(request, form):
        status, due = form.cleaned_data["status"], form.cleaned_data["due"]
        if status != Stage.Status.OPEN and not stage_available(stage):
            form.add_error("status", "Сначала завершите предыдущие этапы.")
        if status == Stage.Status.DONE:
            completed = form.cleaned_data["completed"] or timezone.now()
            if stage.code == "contract" and case.contract_deadline and timezone.localdate(completed) < case.competition:
                form.add_error("completed", "Дата подписания не может предшествовать дате конкурса.")
            if stage.documents.filter(required=True).exclude(status=Document.Status.ACCEPTED).exists():
                form.add_error("status", "Есть обязательные документы, которые ещё не проверены или не выданы.")
            if stage.code == "visit" and not case.visits.filter(status=Visit.Status.DONE).exists():
                form.add_error("status", "Отметьте состоявшийся визит.")
            if stage.code == "meeting" and not case.participations.filter(meeting__time__lte=timezone.now()).exists():
                form.add_error("status", "Требуется прошедшее собрание с записью сотрудника.")
        if not form.errors:
            old_due = stage.due
            stage.status, stage.due = status, due
            stage.completed = (form.cleaned_data["completed"] or timezone.now()) if status == Stage.Status.DONE else None
            stage.save(update_fields=["status", "due", "completed"])
            actual = f" Завершён {timezone.localtime(stage.completed):%d.%m.%Y %H:%M}." if stage.completed else ""
            record(case, request.user, f"{stage.title}. {stage.get_status_display()}. Срок {stage.due:%d.%m.%Y}.{actual}")
            if status == Stage.Status.DONE and stage.code == "release":
                case.access_from = stage.completed
                case.save(update_fields=["access_from"])
                case.stages.filter(code__in=BRIEFING_CODES).update(due=briefing_deadline(timezone.localdate(stage.completed)))
                notify(case, case.employee, "access-open", "Доступ открыт. На прохождение четырёх инструктажей отведено семь дней.")
            elif status == Stage.Status.DONE and stage.code == "decision":
                case.decision, case.decided_at = HiringCase.Decision.PROCEED, stage.completed
                case.save(update_fields=["decision", "decided_at"])
            if status == Stage.Status.DONE or due != old_due:
                notify(case, case.employee, f"stage:{stage.pk}:{status}:{due}", f"{stage.title}. {stage.get_status_display()}.")
            if status == Stage.Status.DONE:
                for following in available_stages(case):
                    for recipient in stage_recipients(case, following.owner):
                        notify(case, recipient, f"available:{following.pk}", f"Доступен этап «{following.title}».")
            return redirect("hiring:case", pk=pk)
    return form_page(request, stage.title, form, case, description=stage.instructions)


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def decline(request, pk):
    case, role = case_for(request, pk, lock=request.method == "POST")
    if (role != Role.HR or case.faculty_onboarding or case.declined
            or case.stages.filter(code="contract", status=Stage.Status.DONE).exists()):
        raise Http404
    form = RefusalForm(request.POST if request.method == "POST" else None)
    if save_condition(request, form):
        case.decision = HiringCase.Decision.DECLINED
        case.refusal_reason = form.cleaned_data["reason"]
        case.decided_at = timezone.now()
        case.save(update_fields=["decision", "refusal_reason", "decided_at"])
        case.visits.filter(status__in=[Visit.Status.REQUESTED, Visit.Status.CONFIRMED]).update(status=Visit.Status.CANCELLED)
        record(case, request.user, f"УКО прекратило оформление. {case.get_refusal_reason_display()}.")
        notify(case, case.employee, "declined", "Оформление прекращено. За разъяснениями обратитесь в УКО.")
        return redirect("hiring:case", pk=pk)
    return form_page(request, "Прекращение оформления", form, case, description=(
        "Фиксируется категория оформленного основания. Диагнозы и медицинские подробности сюда не вносятся."))


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def document(request, pk, doc_id, action):
    case, role = case_for(request, pk, lock=request.method == "POST")
    doc = get_object_or_404(accessible_documents(case, role), pk=doc_id)
    values = request.POST if request.method == "POST" else None
    if action == "upload":
        crypto = cipher(request)
        if not crypto or not can_upload(doc, role):
            raise Http404
        form = UploadForm(values, request.FILES if values is not None else None)
    elif action == "review" and can_review(doc, role):
        if doc.stage.status == Stage.Status.DONE:
            raise Http404
        form = DocumentReview(values, initial={"note": doc.note})
    else:
        raise Http404

    if save_condition(request, form):
        if action == "upload":
            doc.encrypted_file = crypto.encrypt(form.cleaned_data["file"].read())
            doc.file_type = form.file_type
            doc.uploaded = timezone.now()
            doc.status = Document.Status.SUBMITTED
            doc.save(update_fields=["encrypted_file", "file_type", "uploaded", "status"])
            recipient = case.representative if role == Role.MANAGER else case.coordinator
        else:
            doc.status, doc.note = form.cleaned_data["status"], form.cleaned_data["note"]
            doc.save(update_fields=["status", "note"])
            recipient = case.employee
        record(case, request.user, f"{doc.title}. {doc.get_status_display()}.")
        notify(case, recipient, f"document:{doc.pk}:{timezone.now().isoformat()}",
               f"{doc.title}. {doc.get_status_display()}.")
        return redirect("hiring:case", pk=pk)
    return form_page(request, doc.title, form, case, upload=action == "upload")


@login_required
@require_http_methods(["GET"])
def download(request, pk, doc_id):
    case, role = case_for(request, pk)
    doc = get_object_or_404(accessible_documents(case, role), pk=doc_id, uploaded__isnull=False)
    crypto = cipher(request)
    if not crypto or not doc.encrypted_file:
        raise Http404
    try:
        content = crypto.decrypt(bytes(doc.encrypted_file))
    except InvalidToken:
        raise Http404 from None
    ext = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}.get(doc.file_type, "bin")
    record(case, request.user, f"Скачан документ «{doc.title}».")
    answer = HttpResponse(content, content_type=doc.file_type)
    answer["Content-Disposition"] = f'attachment; filename="{doc.code}.{ext}"'
    answer["Cache-Control"] = "private, no-store"
    answer["X-Content-Type-Options"] = "nosniff"
    return answer


def can_request_visit(case):
    return (case.opened and not case.declined
            and not any(stage.code == "handoff" and stage.status != Stage.Status.DONE for stage in route_stages(case))
            and not case.visits.exclude(status=Visit.Status.CANCELLED).exists())


def visit_date_error(case, when):
    date = timezone.localtime(when).date()
    if case.visit_from and date < case.visit_from:
        return f"Визит возможен с {case.visit_from:%d.%m.%Y}."
    if date > case.start:
        return "Выберите дату до выхода или в день выхода."
    return ""


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def request_visit(request, pk):
    case, role = case_for(request, pk, lock=request.method == "POST")
    if role != Role.EMPLOYEE or not can_request_visit(case):
        raise Http404
    form = VisitRequestForm(request.POST if request.method == "POST" else None)
    if save_condition(request, form):
        when = form.cleaned_data["time"]
        error = visit_date_error(case, when)
        if when <= timezone.now():
            error = "Выберите время в будущем."
        if error:
            form.add_error("time", error)
        else:
            visit = Visit.objects.create(case=case, time=when, pass_status=(
                Visit.Pass.REQUESTED if form.cleaned_data["needs_pass"] else Visit.Pass.NONE))
            record(case, request.user, f"Запрошен визит. {visit.get_pass_status_display()}.")
            notify(case, case.coordinator, f"visit:{visit.pk}", "Запрошен визит в Управление кадрового обеспечения.")
            return redirect("hiring:case", pk=pk)
    return form_page(request, "Запись на визит в УКО", form, case)


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def review_visit(request, pk, visit_id):
    case, role = case_for(request, pk, lock=request.method == "POST")
    if role != Role.HR:
        raise Http404
    visit = get_object_or_404(case.visits, pk=visit_id, status__in=[Visit.Status.REQUESTED, Visit.Status.CONFIRMED])
    form = VisitReviewForm(request.POST if request.method == "POST" else None,
                          initial={"time": timezone.localtime(visit.time), "location": visit.location,
                                   "status": visit.status, "pass_status": visit.pass_status})
    if save_condition(request, form):
        data = form.cleaned_data
        when, status = data["time"], data["status"]
        if status == Visit.Status.CONFIRMED:
            error = visit_date_error(case, when)
            if error or when < timezone.now():
                form.add_error("time", error or "Для подтверждения нужно время в будущем.")
            if not data["location"].strip():
                form.add_error("location", "Укажите адрес или номер кабинета.")
        if status == Visit.Status.DONE and (visit.status != Visit.Status.CONFIRMED or visit.time > timezone.now()
                                            or when != visit.time):
            form.add_error("status", "Можно отметить только прошедший подтверждённый визит.")
        if not form.errors:
            for field in ("time", "location", "status", "pass_status"):
                setattr(visit, field, data[field])
            try:
                with transaction.atomic():
                    visit.save(update_fields=["time", "location", "status", "pass_status"])
            except IntegrityError:
                form.add_error("time", "На это время уже подтверждён другой визит.")
            else:
                record(case, request.user, f"Визит. {visit.get_status_display()}. {visit.get_pass_status_display()}.")
                local = timezone.localtime(visit.time)
                notify(case, case.employee, f"visit:{visit.pk}:{timezone.now().isoformat()}",
                       f"Визит {local:%d.%m.%Y %H:%M}. {visit.get_status_display()}. {visit.get_pass_status_display()}.")
                return redirect("hiring:case", pk=pk)
    return form_page(request, "Визит в УКО", form, case)


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def meeting_form(request, pk, meeting_id=None):
    case, role = case_for(request, pk, lock=request.method == "POST")
    if role != ACADEMIC or case.staff != HiringCase.Staff.FACULTY:
        raise Http404
    meeting = None
    if meeting_id:
        meeting = get_object_or_404(Meeting, pk=meeting_id, department=case.department, author=request.user)
    form = MeetingForm(request.POST if request.method == "POST" else None, instance=meeting)
    if save_condition(request, form):
        meeting = form.save(commit=False)
        meeting.author, meeting.department = request.user, case.department
        meeting.save()
        for attendee in visible_cases(request.user, role).filter(department=case.department):
            local = timezone.localtime(meeting.time)
            notify(attendee, attendee.employee, f"meeting:{meeting.pk}:{meeting.time.isoformat()}",
                   f"Вводное собрание «{meeting.title}» {local:%d.%m.%Y %H:%M}.")
        record(case, request.user, "Опубликовано или обновлено вводное собрание ППС.")
        return redirect("hiring:case", pk=pk)
    return form_page(request, "Онлайн-собрание ППС", form, case)


@login_required
def schedule(request):
    if role_of(request.user) != Role.HR:
        raise Http404
    try:
        start = parse_date(request.GET.get("start", "")) or timezone.localdate()
    except ValueError:
        start = timezone.localdate()
    if not 1900 <= start.year <= 2100:
        start = timezone.localdate()
    end = start + timedelta(days=6)
    week = Visit.objects.select_related("case__employee").filter(time__date__range=(start, end)).order_by("time")
    return page(request, "schedule", visits=week, start=start, end=end,
                previous=start - timedelta(days=7), following=start + timedelta(days=7))


def meeting_for(case, meeting_id):
    if case.staff != HiringCase.Staff.FACULTY:
        raise Http404
    return get_object_or_404(Meeting, pk=meeting_id, department=case.department)


@login_required
@require_POST
@transaction.atomic
def register(request, pk, meeting_id):
    case, role = case_for(request, pk, lock=True)
    if role != Role.EMPLOYEE:
        raise Http404
    meeting = meeting_for(case, meeting_id)
    if meeting.time < timezone.now():
        raise Http404
    _, created = Participation.objects.get_or_create(case=case, meeting=meeting)
    if created:
        record(case, request.user, "Сотрудник записался на вводное собрание.")
    return redirect("hiring:case", pk=pk)


@login_required
@require_http_methods(METHODS)
@transaction.atomic
def question(request, pk, meeting_id, question_id=None):
    case, role = case_for(request, pk, lock=request.method == "POST")
    meeting = meeting_for(case, meeting_id)
    data = request.POST if request.method == "POST" else None
    if role == Role.EMPLOYEE and question_id is None:
        form = QuestionForm(data)
        if save_condition(request, form):
            Question.objects.create(case=case, meeting=meeting, text=form.cleaned_data["text"])
            notify(case, case.academic_lead, f"question:{timezone.now().isoformat()}", "Поступил вопрос к вводному собранию.")
            return redirect("hiring:case", pk=pk)
    elif role == ACADEMIC and question_id:
        item = get_object_or_404(case.questions, meeting=meeting, pk=question_id)
        form = AnswerForm(data, initial={"answer": item.answer})
        if save_condition(request, form):
            item.answer = form.cleaned_data["answer"]
            item.save(update_fields=["answer"])
            notify(case, case.employee, f"answer:{item.pk}:{timezone.now().isoformat()}",
                   "Ответ на вопрос к вводному собранию доступен в карточке.")
            return redirect("hiring:case", pk=pk)
    else:
        raise Http404
    return form_page(request, "Вопрос к вводному собранию", form, case)


@login_required
@require_http_methods(METHODS)
def notices(request):
    incoming = Notice.objects.filter(recipient=request.user)
    if request.method == "POST":
        incoming.filter(read=False).update(read=True)
        return redirect("hiring:notices")
    remind(request.user)
    return page(request, "notices", incoming=incoming[:150])


def safe_csv(value):
    text = str(value)
    return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r", "\n")) else text



def report_status(case, current):
    if case.declined:
        return "Оформление прекращено"
    return current.title if current else "Завершено"


@login_required
def report(request):
    role = role_of(request.user)
    if role not in (Role.HR, Role.MANAGER):
        raise Http404
    cases = visible_cases(request.user, role).prefetch_related("stages")
    rows = [(case, *counters(case)) for case in cases]
    if request.GET.get("format") == "csv":
        result = HttpResponse("\ufeff", content_type="text/csv; charset=utf-8")
        result["Content-Disposition"] = 'attachment; filename="onboarding-hiring.csv"'
        writer = csv.writer(result, delimiter=";")
        writer.writerow(["Подразделение", "Категория", "Трудоустройство", "Текущий этап", "Выполнено", "Всего"])
        for case, done, total, current in rows:
            writer.writerow(map(safe_csv, [case.department, case.get_staff_display(), case.get_employment_display(),
                                           report_status(case, current), done, total]))
        return result
    times = []
    for case, _, _, current in rows:
        milestone = "decision" if case.faculty_onboarding else "contract"
        finished = next((stage for stage in route_stages(case) if stage.code == milestone), None)
        if finished and finished.completed and finished.completed >= case.created:
            times.append((finished.completed - case.created).total_seconds() / 3600)
    by_stage = Counter(report_status(case, current) for case, _, _, current in rows)
    by_department = Counter(case.department.name for case, _, _, current in rows if current)
    return page(request, "report", rows=rows, by_stage=by_stage.most_common(),
                by_department=by_department.most_common(), average=round(sum(times) / len(times), 1) if times else None)
