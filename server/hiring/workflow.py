from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from portal.models import Role

from .models import Audit, Document, HiringCase, Notice, Stage, Visit

ACADEMIC = "hiring_umr"
FU_DOCUMENTS = "https://www.fa.ru/employee/applying/npr/"

# Relative deadlines are initial planning values. UCO can adjust each stage.
ROUTE = [
    ("application", "Заявление о приёме", Role.MANAGER, -21,
     "Подразделение принимает заявление и подтверждает согласование с ответственными. Для ППС заявление оформляет кафедра."),
    ("handoff", "Передача заявления в УКО", Role.MANAGER, -18,
     "Представитель подразделения передаёт согласованное заявление в Управление кадрового обеспечения."),
    ("extract", "Поступление выписки из Учёного совета", Role.HR, -15,
     "УКО отмечает получение выписки по итогам конкурса ППС."),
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
    roles = list(user.groups.filter(name__in=[Role.HR, Role.MANAGER, Role.EMPLOYEE, ACADEMIC])
                 .values_list("name", flat=True)[:2])
    return roles[0] if len(roles) == 1 else ""


def visible_cases(user, role):
    query = HiringCase.objects.select_related("employee", "coordinator", "representative", "academic_lead", "department")
    if role == Role.HR:
        return query
    field = {Role.EMPLOYEE: "employee", Role.MANAGER: "representative", ACADEMIC: "academic_lead"}.get(role)
    return query.filter(**{field: user}) if field else query.none()


def record(case, actor, action):
    Audit.objects.create(case=case, actor=actor, action=action)


def notify(case, recipient, key, text):
    Notice.objects.get_or_create(case=case, recipient=recipient, key=key, defaults={"text": text})


def stage_owner(case, code):
    return {Role.HR: case.coordinator, Role.MANAGER: case.representative, ACADEMIC: case.academic_lead}[code]


def generate(case):
    faculty = case.staff == HiringCase.Staff.FACULTY
    external = case.employment == HiringCase.Employment.EXTERNAL
    med = case.medical == HiringCase.Coverage.STANDARD
    psy = case.psychiatric == HiringCase.Coverage.STANDARD
    enabled = {"extract": faculty, "meeting": faculty, "military": case.military,
               "directions": med or psy, "medical": med or psy}
    earliest = max(min(timezone.localdate(), case.start), case.competition or case.created.date())
    earliest = min(earliest, case.start)
    stages = [
        Stage(case=case, code=code, title=title, owner=owner, position=index,
              due=max(earliest, case.start + timedelta(days=offset)), instructions=instructions)
        for index, (code, title, owner, offset, instructions) in enumerate(ROUTE, 1)
        if enabled.get(code, True)
    ]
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
    if faculty:
        packet.append(("research", "Список научных трудов"))
    if case.criminal_record == HiringCase.Coverage.STANDARD:
        packet.append(("criminal", "Справка о наличии или отсутствии судимости"))

    def document(stage, code, title, owner=Role.EMPLOYEE, required=True):
        return Document(case=case, stage=stages[stage], code=code, title=title, owner=owner, required=required)

    documents = [document("application", "signed_application", "Согласованное заявление о приёме", Role.MANAGER)]
    documents.extend(document("documents", code, name, required=code != "work_record_first")
                     for code, name in packet)
    if faculty:
        documents.append(document("extract", "council_extract", "Выписка из Учёного совета", Role.HR))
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
    documents.append(document("briefing", "briefing_sheet", "Контрольный лист инструктажей, 2 экземпляра"))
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
    stages = Stage.objects.exclude(status=Stage.Status.DONE).filter(due__lte=deadline).select_related(
        "case__employee", "case__coordinator", "case__representative", "case__academic_lead")
    if user:
        stages = stages.filter(Q(case__employee=user) | Q(case__coordinator=user) |
                               Q(case__representative=user) | Q(case__academic_lead=user))
    for stage in stages:
        recipients = {stage.case.employee, stage_owner(stage.case, stage.owner)}
        if user:
            recipients &= {user}
        for recipient in recipients:
            phase = "overdue" if stage.due < today else "due"
            message = "Истёк срок" if phase == "overdue" else "Приближается срок"
            notify(stage.case, recipient, f"stage:{stage.pk}:{stage.due}:{phase}",
                   f"{message} {stage.due:%d.%m.%Y}. {stage.title}")

    visits = Visit.objects.filter(status=Visit.Status.CONFIRMED, time__date__range=(today, deadline)).select_related(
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
        department__hiring_meetings__time__date__range=(today, deadline)).select_related("employee").prefetch_related(
            "department__hiring_meetings").distinct()
    if user:
        cases = cases.filter(employee=user)
    for case in cases:
        for meeting in case.department.hiring_meetings.all():
            local = timezone.localtime(meeting.time)
            if today <= local.date() <= deadline:
                notify(case, case.employee, f"meeting-reminder:{meeting.pk}:{meeting.time.isoformat()}",
                       f"Вводное собрание «{meeting.title}» {local:%d.%m.%Y %H:%M}.")
