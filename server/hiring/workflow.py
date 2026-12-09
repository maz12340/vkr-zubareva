from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from portal.models import Role

from .models import Audit, Document, HiringCase, Notice, Stage, Visit
from .process import ACADEMIC, COMPETITION_EXTRACT, DEPENDENCIES, FACULTY_EXCLUDED_STAGES, FACULTY_STAGES, ROUTE, TEAM_LABELS

# Relative deadlines are initial planning values. UCO can adjust each stage.
LEGACY_ROUTE = [
    ("application", "Заявление о приёме", Role.MANAGER, -21,
     "Подразделение принимает заявление и подтверждает согласование с ответственными. Для ППС заявление оформляет кафедра."),
    ("handoff", "Передача заявления в УКО", Role.MANAGER, -18,
     "Представитель подразделения передаёт согласованное заявление в Управление кадрового обеспечения."),
    ("documents", "Полный комплект документов", Role.HR, -12,
     "Соберите документы по вашему списку. УКО может отметить проверку оригиналов и копий при личном визите."),
    ("visit", "Первый визит в УКО", Role.HR, -10,
     "Запросите время визита и укажите, нужен ли пропуск. УКО подтвердит время и сообщит место встречи."),
    ("military", "Воинский учёт во Втором отделе", Role.HR, -8,
     "Для состоящих на воинском учёте. УКО отмечает прохождение шага во Втором отделе."),
    ("directions", "Направления от УКО", Role.HR, -7,
     "Получите направления на предварительный медосмотр и психиатрическое освидетельствование по назначенному перечню."),
    ("medical", "Предварительный медосмотр и освидетельствование", Role.HR, -4,
     "Предъявите предусмотренные для должности подтверждения. УКО проверяет факт прохождения."),
    ("briefing", "Инструктажи по охране труда и пожарной безопасности", Role.HR, -3,
     "УКО выдаёт бланки. Пройдите инструктажи и представьте контрольный лист в двух экземплярах."),
    ("contract", "Подписание трудового договора", Role.HR, -2,
     "УКО фиксирует факт подписания и при необходимости прикрепляет копию договора."),
    ("order", "Ознакомление с приказом о приёме", Role.HR, -1,
     "Если приказ оформлен, УКО фиксирует ознакомление. Применимость проверяется по порядку оформления в подразделении."),
    ("access", "Кампусная карта и учётная запись", Role.HR, 0,
     "УКО подтверждает выдачу кампусной карты и создание учётной записи."),
    ("meeting", "Вводное онлайн-собрание ППС", ACADEMIC, 5,
     "Запишитесь на встречу подразделения. Заместитель заведующего кафедрой по УМР размещает ссылку и материалы."),
]


def role_of(user):
    roles = list(user.groups.filter(name__in=[Role.HR, Role.MANAGER, Role.EMPLOYEE, ACADEMIC, *TEAM_LABELS])
                 .values_list("name", flat=True)[:2])
    return roles[0] if len(roles) == 1 else ""


def visible_cases(user, role):
    query = HiringCase.objects.select_related("employee", "coordinator", "representative", "academic_lead", "department")
    if role == Role.HR:
        return query
    if role == Role.EMPLOYEE:
        return query.filter(employee=user).filter(Q(process_version=1) | Q(access_from__isnull=False))
    field = {Role.MANAGER: "representative", ACADEMIC: "academic_lead"}.get(role)
    if field:
        return query.filter(**{field: user})
    if role in TEAM_LABELS:
        code = next(code for code, _, owner, _, _ in ROUTE if owner == role)
        outstanding = Stage.objects.filter(case=OuterRef("pk"), code__in=DEPENDENCIES.get(code, ())).exclude(
            status=Stage.Status.DONE).exclude(case__staff=HiringCase.Staff.FACULTY, case__process_version__lt=3, code__in=FACULTY_EXCLUDED_STAGES)
        return query.filter(stages__code=code).exclude(decision=HiringCase.Decision.DECLINED).filter(~Exists(outstanding))
    return query.none()


def route_stages(case):
    rows = list(case.stages.all())
    if not case.faculty_onboarding:
        return rows
    active = [stage for stage in rows if stage.code not in FACULTY_EXCLUDED_STAGES]
    for stage in active:
        if stage.code in FACULTY_STAGES:
            stage.title, stage.instructions = FACULTY_STAGES[stage.code]
    return active


def dependencies(case, code):
    if case.faculty_onboarding and code == "order":
        return ["decision"]
    if case.contract_deadline and code == "release":
        return ["documents", "extract"]
    return DEPENDENCIES.get(code, ())


def available_stages(case, stages=None):
    rows = list(route_stages(case) if stages is None else stages)
    if case.declined:
        return []
    unfinished = {stage.code for stage in rows if stage.status != Stage.Status.DONE}
    if case.process_version == 1:
        return [next(stage for stage in rows if stage.code in unfinished)] if unfinished else []
    return [stage for stage in rows if stage.code in unfinished and not unfinished.intersection(
        dependencies(case, stage.code))]


def stage_available(stage):
    return any(item.pk == stage.pk for item in available_stages(stage.case))


def record(case, actor, action):
    Audit.objects.create(case=case, actor=actor, action=action)


def notify(case, recipient, key, text):
    if recipient and (recipient.pk != case.employee_id or case.opened):
        Notice.objects.get_or_create(case=case, recipient=recipient, key=key, defaults={"text": text})


def stage_recipients(case, role):
    person = {Role.HR: case.coordinator, Role.MANAGER: case.representative, ACADEMIC: case.academic_lead}.get(role)
    if person:
        return [person]
    if role in TEAM_LABELS:
        return get_user_model().objects.filter(groups__name=role, is_active=True)
    return []


def generate(case):
    faculty = case.faculty_onboarding
    external = case.employment == HiringCase.Employment.EXTERNAL
    med = case.medical == HiringCase.Coverage.STANDARD
    psy = case.psychiatric == HiringCase.Coverage.STANDARD
    enabled = {"meeting": case.staff == HiringCase.Staff.FACULTY, "military": case.military,
               "directions": med or psy, "medical": med or psy}
    route = LEGACY_ROUTE if case.process_version == 1 else ROUTE
    if case.contract_deadline:
        route = [*route[:2], COMPETITION_EXTRACT, *route[2:]]
    earliest = min(timezone.localdate(case.created), case.start)
    stages = []
    for index, (code, title, owner, offset, instructions) in enumerate(route, 1):
        if not enabled.get(code, True) or (faculty and code in FACULTY_EXCLUDED_STAGES):
            continue
        if faculty and code in FACULTY_STAGES:
            title, instructions = FACULTY_STAGES[code]
        target = min(case.start, case.contract_deadline) if case.contract_deadline and offset < 0 else case.start
        due = case.contract_deadline if case.contract_deadline and code == "contract" else max(
            earliest, target + timedelta(days=offset))
        stages.append(Stage(case=case, code=code, title=title, owner=owner, position=index,
                            due=due, instructions=instructions))
    Stage.objects.bulk_create(stages)
    stages = {stage.code: stage for stage in case.stages.all()}

    packet = [
        ("passport", "Паспорт и копия"),
        ("education", "Документы об образовании и повышении квалификации и копии"),
        ("photo", "Одна фотография 4 × 5,5"),
        ("personnel", "Заполненный листок по учёту кадров"),
        ("biography", "Автобиография"),
        ("consent", "Согласие на обработку персональных данных"),
    ]
    if external:
        packet.append(("work_record_external", "Заверенная копия трудовой книжки с основного места работы или СТД-Р"))
    elif case.first_job:
        packet.append(("work_record_first", "Заявление на оформление трудовой книжки, если применимо"))
    else:
        packet.append(("work_record", "Трудовая книжка или сведения о трудовой деятельности (СТД-Р)"))
    if not case.first_job:
        packet.append(("insurance", "Страховое свидетельство пенсионного страхования и копия"))
    if case.has_tax_certificate:
        packet.append(("tax", "Свидетельство ИНН и копия"))
    if case.renamed:
        packet.append(("marriage", "Свидетельство о заключении или расторжении брака при смене фамилии"))
    if case.military:
        packet.append(("military_record", "Документы воинского учёта"))
    if case.has_awards:
        packet.append(("awards", "Копии удостоверений к государственным, правительственным и ведомственным наградам"))
    if case.staff in (HiringCase.Staff.FACULTY, HiringCase.Staff.SCIENTIFIC) or (
            case.process_version >= 3 and not external):
        packet.append(("research", "Список научных трудов"))
    elif case.staff == HiringCase.Staff.TEACHER:
        packet.append(("research", "Список научных трудов при наличии"))
    if case.staff == HiringCase.Staff.TEACHER:
        packet.append(("medical_book", "Личная медицинская книжка"))
    if case.criminal_record == HiringCase.Coverage.STANDARD:
        packet.append(("criminal", "Справка о наличии или отсутствии судимости"))

    def document(stage, code, title, owner=Role.EMPLOYEE, required=True):
        return Document(case=case, stage=stages[stage], code=code, title=title, owner=owner, required=required)

    documents = []
    if "application" in stages:
        documents.append(document("application", "signed_application", "Согласованное заявление о приёме", Role.MANAGER))
    def required(code):
        if code == "research" and case.staff == HiringCase.Staff.TEACHER:
            return False
        return code != "work_record_first" or case.process_version >= 3

    documents.extend(document("documents", code, name, required=required(code)) for code, name in packet)
    if "extract" in stages:
        documents.append(document("extract", "competition_extract", "Выписка по итогам конкурса ППС", Role.HR))
    if med:
        documents.extend([
            document("directions", "medical_direction", "Направление на предварительный медосмотр", Role.HR),
            document("medical", "medical_result", "Справка о прохождении предварительного медосмотра"),
        ])
    if psy:
        documents.extend([
            document("directions", "psychiatric_direction", "Направление на психиатрическое освидетельствование", Role.HR),
            document("medical", "psychiatric_result", "Справка о прохождении психиатрического освидетельствования"),
        ])
    sheet_step = "briefing" if case.process_version == 1 else "decision"
    documents.append(document(sheet_step, "briefing_sheet", "Контрольный лист по охране труда и пожарной безопасности, 2 экземпляра"))
    if "contract" in stages:
        documents.append(document("contract", "signed_contract", "Подписанный трудовой договор", Role.HR, False))
    Document.objects.bulk_create(documents)


def next_business_day(day):
    day += timedelta(days=1)
    while day.weekday() > 4:
        day += timedelta(days=1)
    return day


def remind(user=None):
    today = timezone.localdate()
    deadline = next_business_day(today)
    query = HiringCase.objects.exclude(decision=HiringCase.Decision.DECLINED)
    if user:
        query = query.filter(pk__in=visible_cases(user, role_of(user)).values("pk"))
    query = query.filter(stages__due__lte=deadline).select_related(
        "employee", "coordinator", "representative", "academic_lead").prefetch_related("stages").distinct()
    for case in query:
        stages = route_stages(case)
        active = available_stages(case, stages)
        if case.contract_deadline:
            # Notify UCO about the contest deadline even if prerequisite stages are pending.
            active.extend(stage for stage in stages if stage.code == "contract"
                          and stage.status != Stage.Status.DONE and stage not in active)
        for stage in active:
            if stage.due > deadline:
                continue
            recipients = set(stage_recipients(case, stage.owner))
            if case.opened:
                recipients.add(case.employee)
            if user:
                recipients &= {user}
            for recipient in recipients:
                phase = "overdue" if stage.due < today else "due"
                message = "Истёк срок" if phase == "overdue" else "Приближается срок"
                notify(case, recipient, f"stage:{stage.pk}:{stage.due}:{phase}",
                       f"{message} {stage.due:%d.%m.%Y}. {stage.title}")

    visits = Visit.objects.filter(status=Visit.Status.CONFIRMED, time__date__range=(today, deadline)).exclude(
        case__decision=HiringCase.Decision.DECLINED).select_related(
        "case__employee", "case__coordinator")
    if user:
        visits = visits.filter(Q(case__employee=user) | Q(case__coordinator=user))
    for visit in visits:
        recipients = {visit.case.employee, visit.case.coordinator}
        local = timezone.localtime(visit.time)
        for recipient in recipients & {user} if user else recipients:
            notify(visit.case, recipient, f"visit-reminder:{visit.pk}:{visit.time.isoformat()}",
                   f"Визит в УКО {local:%d.%m.%Y %H:%M}. {visit.get_pass_status_display()}.")

    cases = HiringCase.objects.filter(staff=HiringCase.Staff.FACULTY,
        department__hiring_meetings__time__date__range=(today, deadline)).exclude(
            decision=HiringCase.Decision.DECLINED).select_related("employee").prefetch_related(
            "department__hiring_meetings").distinct()
    if user:
        cases = cases.filter(employee=user)
    for case in cases:
        for meeting in case.department.hiring_meetings.all():
            local = timezone.localtime(meeting.time)
            if today <= local.date() <= deadline:
                notify(case, case.employee, f"meeting-reminder:{meeting.pk}:{meeting.time.isoformat()}",
                       f"Вводное собрание «{meeting.title}» {local:%d.%m.%Y %H:%M}.")
