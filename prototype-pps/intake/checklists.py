from .models import RouteType, Status, Task

UNIVERSITY = "https://www.fa.ru/employee/applying/npr/"
UPLOADS = "https://www.fa.ru/upload/constructor/"

APPLICATIONS = {
    RouteType.FACULTY: (
        "Заявление о приёме на должность ППС по результатам конкурса",
        "b51/8tfor38jxo29ufoe45m8r4u1957lcqjr/Forma-zayavleniya-o-prieme-na-rabotu-na-dolzhnosti-PPS-po-rezultatam-konkursa.docx",
    ),
    RouteType.RESEARCH: (
        "Заявление о приёме на должность научного работника по результатам конкурса",
        "a2d/qqeb0d58ucb7k9jwnh3fr6fmya7rmgtl/Forma-zayavleniya-o-prieme-na-rabotu-nauchnogo-rabotnika-po-rezultatam-konkursa.docx",
    ),
    RouteType.TEACHER: (
        "Заявление о приёме на должность педагогического работника",
        "81c/253qpbax5g29dl1d4qhuhjwbac59jpp6/Forma-zayavleniya-o-prieme-na-rabotu-na-dolzhnost-pedagogicheskogo-rabotnika-_kolledzhi_-Litsey_.docx",
    ),
}
BIOGRAPHY = (
    "Бланк автобиографии",
    "6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc",
)
OTHER_FORMS = (
    ("Листок по учёту кадров", "4f0/j0fookde4agqclqlou7v0ysyz8zda40d/Blank-listka-po-uchetu-kadrov.doc"),
    BIOGRAPHY,
    ("Согласие на обработку персональных данных", "34a/2scqxjczihcd326vorpec1jkys3y5d7v/Forma-soglasiya-na-obrabotku-personalnykh-dannykh.doc"),
)
EMPLOYMENT_RECORD = (
    "Заявление об оформлении трудовой книжки, если требуется",
    "d5d/s111rskggqdad5d5mcxa231fu5g2sjj3/Forma-zayavleniya-ob-oformlenii-trudovoy-knizhki.doc",
)


def university_forms(employee):
    application = APPLICATIONS.get(employee.route_type)
    forms = (application, EMPLOYMENT_RECORD, BIOGRAPHY) if application else OTHER_FORMS
    return [
        *({"label": label, "url": UPLOADS + path} for label, path in forms),
        {"label": "Перечень документов на сайте университета", "url": UNIVERSITY},
    ]


def create_checklist(employee, military_required):
    stages = [
        ("documents", "Заявление и комплект документов",
         "Скачайте нужные бланки и подготовьте комплект по перечню университета."),
        ("military", "Воинский учёт", "Уточните порядок оформления во Втором отделе."),
        ("medical", "Предварительный медосмотр",
         "Пройдите медосмотр и получите подтверждение заключения."),
        ("safety", "Инструктаж по охране труда", "Пройдите инструктаж у ответственного специалиста."),
        ("fire", "Инструктаж по пожарной безопасности", "Пройдите инструктаж у ответственного специалиста."),
        ("info", "Инструктаж по информационной безопасности", "Пройдите инструктаж у ответственного специалиста."),
        ("civil", "Инструктаж по гражданской обороне", "Пройдите инструктаж у ответственного специалиста."),
        ("contract", "Подписание трудового договора", "Подпишите трудовой договор в УКО."),
        ("order", "Ознакомление с приказом о приёме", "Ознакомьтесь с приказом о приёме в УКО."),
        ("account", "Рабочая учётная запись", "IT-поддержка создаёт рабочую учётную запись."),
        ("card", "Кампусная карта", "Управление режима и охраны оформляет кампусную карту."),
        ("payroll", "Оформление получения заработной платы", "Бухгалтерия подтверждает оформление."),
    ]
    statuses = {"documents": Status.READY}
    if not military_required:
        statuses["military"] = Status.SKIPPED
    resources = {
        "documents": university_forms(employee),
        "medical": [{"label": "Клиника «Индивита»", "url": "https://klinikaindivita.ru/"}],
    }
    Task.objects.bulk_create([
        Task(
            employee=employee, code=code, position=position, title=title, description=description,
            status=statuses.get(code, Status.WAITING), resources=resources.get(code, []),
        )
        for position, (code, title, description) in enumerate(stages, start=1)
    ])
