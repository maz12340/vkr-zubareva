from calendar import monthrange
from datetime import timedelta

from portal.models import Role

ACADEMIC = "hiring_umr"
LABOR = "hiring_labor"
FIRE = "hiring_fire"
INFOSEC = "hiring_infosec"
CIVIL = "hiring_civil"
MILITARY = "hiring_military"
GUARD = "hiring_guard"
PAYROLL = "hiring_payroll"

TEAM_LABELS = {
    LABOR: "Охрана труда",
    FIRE: "Пожарная безопасность",
    INFOSEC: "Информационная безопасность",
    CIVIL: "Гражданская оборона",
    MILITARY: "Второй отдел",
    Role.IT: "ИТ-поддержка",
    GUARD: "Управление режима и охраны",
    PAYROLL: "Бухгалтерия",
}
TEAM_LOGINS = {
    LABOR: "labor", FIRE: "fire", INFOSEC: "infosec", CIVIL: "civil",
    MILITARY: "military", Role.IT: "it", GUARD: "guard", PAYROLL: "payroll",
}

FU_GUIDE = "https://www.fa.ru/employee/applying/guide/"
FU_DOCUMENTS = "https://www.fa.ru/employee/applying/npr/"
FU_FORM = "https://www.fa.ru/upload/constructor/ae8/18fdn0i7p61gaw5doq8h8uybrw9sr8gn/image.png"
WEEKDAYS = "Понедельник–четверг"
CONTACTS = {
    "uko": {
        "title": "Управление кадрового обеспечения",
        "location": "Точный адрес и кабинет УКО указаны в подтверждении визита.",
        "phone": "+7 (499) 943-93-52", "tel": "+74999439352",
        "source": "Контакт из переданного ТЗ. Часы приёма уточняются при записи.",
    },
    "labor": {
        "title": "Вводный инструктаж по охране труда",
        "location": "Ленинградский проспект, д. 49/2, кабинет 1",
        "hours": [(WEEKDAYS, "10:00–11:30, 13:00–17:30"), ("Пятница", "10:00–11:30, 13:00–16:15")],
    },
    "fire": {
        "title": "Вводный инструктаж по пожарной безопасности",
        "location": "Ленинградский проспект, д. 49/2, кабинет 136",
        "hours": [(WEEKDAYS, "10:00–12:00, 15:00–16:00"), ("Пятница", "10:00–12:00, 15:00–16:00")],
        "source": "По вопросам кабинета обращайтесь через УКО.",
        "phone": "+7 (499) 943-93-52 (УКО)", "tel": "+74999439352",
    },
    "infosec": {
        "title": "Вводный инструктаж по информационной безопасности",
        "location": "Ленинградский проспект, д. 49/2, кабинет 3, 1-й этаж",
        "hours": [(WEEKDAYS, "10:00–11:00, 15:00–17:00"), ("Пятница", "10:00–11:00, 15:00–16:00")],
    },
    "civil": {
        "title": "Вводный инструктаж по гражданской обороне",
        "location": "Адрес, кабинет и часы сообщает УКО при выдаче контрольного листа.",
    },
}

BRIEFINGS = (
    ("labor", LABOR), ("fire", FIRE), ("infosec", INFOSEC), ("civil", CIVIL),
)
BRIEFING_CODES = frozenset(code for code, _ in BRIEFINGS)
BRIEFING_INSTRUCTIONS = (
    "Заполните контрольный лист и предъявите его очно. Ответственный подтверждает факт прохождения в системе."
)

# Calendar week for on-site briefings starts when UCO issues the control sheet.
def briefing_deadline(issued):
    return issued + timedelta(days=7)


def competition_deadline(day):
    month = day.month % 12 + 1
    year = day.year + (day.month == 12)
    return day.replace(year=year, month=month, day=min(day.day, monthrange(year, month)[1]))


FACULTY_EXCLUDED_STAGES = frozenset({"application", "handoff", "extract", "contract"})
FACULTY_STAGES = {
    "documents": ("Передача карточки и проверка кадровых сведений",
                  "УКО открывает маршрут принятого преподавателя и проверяет документы для оставшихся кадровых действий."),
    "decision": ("Проверка завершения кадровых процедур",
                 "УКО сверяет контрольный лист, состоявшийся визит и применимые подтверждения."),
    "order": ("Ознакомление с кадровыми документами",
              "УКО отмечает ознакомление с локальными документами и правилами, применимыми к принятому преподавателю."),
}


COMPETITION_EXTRACT = (
    "extract", "Поступление выписки по итогам конкурса", Role.HR, -18,
    "УКО подтверждает, что получена выписка с результатами конкурса на должность ППС.",
)

ROUTE = [
    ("application", "Заявление о приёме", Role.MANAGER, -21,
     "Кандидат заполняет заявление по своей категории. Подразделение принимает заявление и подтверждает согласование."),
    ("handoff", "Передача заявления в УКО", Role.MANAGER, -19,
     "Представитель подразделения передаёт согласованное заявление в Управление кадрового обеспечения."),
    ("documents", "Полный комплект документов", Role.HR, -17,
     "УКО сверяет перечень для данного вида трудоустройства, принимает документы и фиксирует проверку."),
    ("release", "Выдача контрольного листа и открытие доступа", Role.HR, -16,
     "УКО выдаёт контрольный лист по охране труда и пожарной безопасности в двух экземплярах. После отметки сотрудник получает доступ к своей карточке."),
    ("visit", "Визит в УКО", Role.HR, -14,
     "Сотрудник запрашивает время визита. УКО указывает адрес, кабинет и при необходимости организует пропуск."),
    ("directions", "Выдача направлений УКО", Role.HR, -15,
     "УКО выдаёт направления на предварительный медосмотр и освидетельствование по требованиям к должности."),
    *((code, CONTACTS[code]["title"], owner, -9, BRIEFING_INSTRUCTIONS) for code, owner in BRIEFINGS),
    ("medical", "Предварительный медосмотр и освидетельствование", Role.HR, -8,
     "Сотрудник проходит обязательные процедуры по направлениям. УКО отмечает получение заключения."),
    ("decision", "Решение УКО по оформлению", Role.HR, -5,
     "УКО проверяет результаты и подтверждает продолжение оформления либо регистрирует прекращение процедуры."),
    ("contract", "Подписание трудового договора", Role.HR, -3,
     "УКО фиксирует факт и дату подписания."),
    ("order", "Ознакомление с приказом о приёме", Role.HR, -2,
     "УКО фиксирует ознакомление, когда приказ оформлен."),
    ("handoff_1c", "Учёт в 1С и передача сведений", Role.HR, -1,
     "УКО вносит данные в 1С и передаёт сведения бухгалтерии и Управлению режима и охраны. В системе отмечается факт передачи."),
    ("military", "Воинский учёт во Втором отделе", MILITARY, -1,
     "Второй отдел подтверждает, что сотрудник явился. Сведения из военного билета вводить не требуется."),
    ("account", "Оформление рабочей учётной записи", Role.IT, 0,
     "ИТ-поддержка создаёт рабочую учётную запись в корпоративной системе и отмечает готовность."),
    ("campus", "Оформление и выдача кампусной карты", GUARD, 0,
     "Управление режима и охраны подтверждает оформление карты принятого сотрудника."),
    ("payroll", "Заявление на получение заработной платы", PAYROLL, 0,
     "Бухгалтерия отмечает получение заявления. Банковские реквизиты передаются по установленному бухгалтерией каналу."),
    ("meeting", "Вводное онлайн-собрание ППС", ACADEMIC, 5,
     "Ответственный по УМР размещает ссылку и материалы. Сотрудник записывается и может задать вопросы."),
]

DEPENDENCIES = {
    "handoff": ["application"], "documents": ["handoff"],
    "release": ["documents"], "visit": ["release"], "directions": ["release"],
    **{code: ["release"] for code in BRIEFING_CODES},
    "medical": ["directions"],
    "decision": ["visit", *(code for code, _ in BRIEFINGS), "medical"],
    "contract": ["decision"], "order": ["contract"], "handoff_1c": ["order"], "military": ["handoff_1c"],
    "account": ["handoff_1c", "military"], "campus": ["handoff_1c", "account"],
    "payroll": ["handoff_1c", "campus"], "meeting": ["order"],
}
