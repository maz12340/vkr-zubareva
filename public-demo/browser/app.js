const migrations = ["CREATE TABLE IF NOT EXISTS accounts (\n    id TEXT PRIMARY KEY NOT NULL,\n    username TEXT NOT NULL UNIQUE,\n    password_hash TEXT NOT NULL,\n    role TEXT NOT NULL CHECK (role IN ('hr', 'employee')),\n    must_change INTEGER NOT NULL DEFAULT 0 CHECK (must_change IN (0, 1)),\n    session_version INTEGER NOT NULL DEFAULT 0,\n    full_name TEXT NOT NULL DEFAULT '',\n    department TEXT NOT NULL DEFAULT '',\n    route_type TEXT NOT NULL DEFAULT '',\n    issued_by TEXT REFERENCES accounts(id),\n    created_at INTEGER NOT NULL\n);\n","CREATE TABLE IF NOT EXISTS onboarding_tasks (\n    employee_id TEXT NOT NULL REFERENCES accounts(id),\n    position INTEGER NOT NULL,\n    title TEXT NOT NULL,\n    description TEXT NOT NULL,\n    status TEXT NOT NULL,\n    resources TEXT NOT NULL,\n    PRIMARY KEY (employee_id, position)\n);\n","CREATE TABLE IF NOT EXISTS sessions (\n    token_hash TEXT PRIMARY KEY NOT NULL,\n    account_id TEXT NOT NULL REFERENCES accounts(id),\n    account_version INTEGER NOT NULL,\n    expires_at INTEGER NOT NULL\n);\n","CREATE TABLE IF NOT EXISTS login_attempts (\n    address_hash TEXT PRIMARY KEY NOT NULL,\n    time_slot INTEGER NOT NULL,\n    attempts INTEGER NOT NULL\n);\n","CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);\n","ALTER TABLE accounts ADD COLUMN duty TEXT NOT NULL DEFAULT '';\n","ALTER TABLE onboarding_tasks ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;\n","CREATE TABLE IF NOT EXISTS file_versions (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  employee_id TEXT NOT NULL REFERENCES accounts(id),\n  position INTEGER NOT NULL,\n  slot TEXT NOT NULL,\n  object_key TEXT NOT NULL UNIQUE,\n  original_name TEXT NOT NULL,\n  content_type TEXT NOT NULL,\n  size INTEGER NOT NULL,\n  uploaded_at INTEGER NOT NULL\n);\n","CREATE INDEX IF NOT EXISTS file_versions_task ON file_versions(employee_id, position, slot, id);\n","CREATE TABLE IF NOT EXISTS workflow_events (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  employee_id TEXT NOT NULL REFERENCES accounts(id),\n  position INTEGER NOT NULL,\n  actor_id TEXT NOT NULL REFERENCES accounts(id),\n  action TEXT NOT NULL,\n  note TEXT NOT NULL DEFAULT '',\n  corrections TEXT NOT NULL DEFAULT '[]',\n  occurred_at INTEGER NOT NULL\n);\n","CREATE INDEX IF NOT EXISTS workflow_events_account ON workflow_events(employee_id, position, id);\n","CREATE TABLE IF NOT EXISTS directory (\n  owner_id TEXT NOT NULL REFERENCES accounts(id),\n  position INTEGER NOT NULL,\n  address TEXT NOT NULL DEFAULT '',\n  hours TEXT NOT NULL DEFAULT '',\n  contact TEXT NOT NULL DEFAULT '',\n  instructions TEXT NOT NULL DEFAULT '',\n  PRIMARY KEY(owner_id, position)\n);\n","ALTER TABLE accounts ADD COLUMN due_date TEXT NOT NULL DEFAULT '';\n","ALTER TABLE accounts ADD COLUMN document_spec TEXT NOT NULL DEFAULT '';\n","CREATE TABLE IF NOT EXISTS document_templates (\n  owner_id TEXT NOT NULL REFERENCES accounts(id),\n  category TEXT NOT NULL,\n  spec TEXT NOT NULL,\n  PRIMARY KEY(owner_id, category)\n);\n","CREATE TABLE IF NOT EXISTS demo_workspaces (\n  owner_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id),\n  token_hash TEXT NOT NULL UNIQUE,\n  example_id TEXT NOT NULL REFERENCES accounts(id),\n  second_id TEXT NOT NULL REFERENCES accounts(id),\n  expires_at INTEGER NOT NULL\n);\n","CREATE TABLE IF NOT EXISTS category_labels (\n  owner_id TEXT NOT NULL REFERENCES accounts(id),\n  category TEXT NOT NULL,\n  label TEXT NOT NULL,\n  PRIMARY KEY(owner_id, category)\n);\n","ALTER TABLE workflow_events ADD COLUMN from_status TEXT NOT NULL DEFAULT '';\n","ALTER TABLE workflow_events ADD COLUMN to_status TEXT NOT NULL DEFAULT '';\n","ALTER TABLE accounts ADD COLUMN start_date TEXT NOT NULL DEFAULT '';\n","ALTER TABLE accounts ADD COLUMN wizard_position INTEGER;\n","ALTER TABLE accounts ADD COLUMN inbox_seen_at INTEGER NOT NULL DEFAULT 0;\n","CREATE TABLE IF NOT EXISTS engagement_notices (\n  id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL REFERENCES accounts(id),\n  title TEXT NOT NULL, href TEXT NOT NULL, created_at INTEGER NOT NULL\n);\n","CREATE TABLE IF NOT EXISTS visit_slots (\n  id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id),\n  starts_at INTEGER NOT NULL, location TEXT NOT NULL,\n  employee_id TEXT REFERENCES accounts(id),\n  state TEXT NOT NULL DEFAULT 'open', pass_status TEXT NOT NULL DEFAULT 'none',\n  UNIQUE(owner_id, starts_at)\n);\n","CREATE TABLE IF NOT EXISTS department_meetings (\n  id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES accounts(id),\n  department TEXT NOT NULL, title TEXT NOT NULL, agenda TEXT NOT NULL,\n  starts_at INTEGER NOT NULL, meeting_url TEXT NOT NULL\n);\n","CREATE TABLE IF NOT EXISTS meeting_responses (\n  meeting_id TEXT NOT NULL REFERENCES department_meetings(id), employee_id TEXT NOT NULL REFERENCES accounts(id),\n  response TEXT NOT NULL, PRIMARY KEY (meeting_id, employee_id)\n);\n","ALTER TABLE accounts ADD COLUMN sex TEXT NOT NULL DEFAULT '' CHECK (sex IN ('', 'M', 'F'));\n","ALTER TABLE demo_workspaces ADD COLUMN seed_progress INTEGER NOT NULL DEFAULT 1 CHECK(seed_progress IN (0, 1));\n","ALTER TABLE demo_workspaces ADD COLUMN preset_version INTEGER NOT NULL DEFAULT 0;\n","ALTER TABLE demo_workspaces ADD COLUMN facilities_owner_id TEXT REFERENCES accounts(id);\n","UPDATE accounts\nSET issued_by = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = accounts.issued_by)\nWHERE role = 'employee' AND issued_by IN (SELECT facilities_owner_id FROM demo_workspaces);\n\nUPDATE department_meetings\nSET owner_id = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = department_meetings.owner_id)\nWHERE owner_id IN (SELECT facilities_owner_id FROM demo_workspaces);\n\nUPDATE OR IGNORE visit_slots\nSET owner_id = (SELECT owner_id FROM demo_workspaces WHERE facilities_owner_id = visit_slots.owner_id)\nWHERE owner_id IN (SELECT facilities_owner_id FROM demo_workspaces);\n\nUPDATE accounts\nSET password_hash = '!demo', session_version = session_version + 1\nWHERE id IN (SELECT facilities_owner_id FROM demo_workspaces)\n   OR (role = 'hr' AND issued_by IN (SELECT facilities_owner_id FROM demo_workspaces))\n   OR (duty IN ('medical', 'military') AND issued_by IN (SELECT owner_id FROM demo_workspaces));\n","UPDATE onboarding_tasks\nSET status = 'waiting', revision = revision + 1\nWHERE position IN (11, 12) AND status = 'ready'\n  AND employee_id IN (\n    SELECT t.employee_id FROM onboarding_tasks t JOIN accounts a ON a.id = t.employee_id\n    WHERE t.position = 2 AND t.status = 'skipped' AND a.sex = 'M'\n  );\n\nUPDATE onboarding_tasks\nSET status = CASE WHEN EXISTS (\n  SELECT 1 FROM onboarding_tasks package\n  WHERE package.employee_id = onboarding_tasks.employee_id\n    AND package.position = 1 AND package.status = 'done'\n) THEN 'ready' ELSE 'waiting' END,\nrevision = revision + 1\nWHERE position = 2 AND status = 'skipped'\n  AND employee_id IN (SELECT id FROM accounts WHERE sex = 'M');\n"];
migrations.push("ALTER TABLE accounts ADD COLUMN psych_required INTEGER NOT NULL DEFAULT 0 CHECK (psych_required IN (0, 1))");
migrations.push("ALTER TABLE accounts ADD COLUMN archived_at INTEGER");
migrations.push("ALTER TABLE onboarding_tasks ADD COLUMN employee_reported INTEGER CHECK (employee_reported IN (0, 1))");
migrations.push("ALTER TABLE onboarding_tasks ADD COLUMN card_ready INTEGER NOT NULL DEFAULT 0 CHECK (card_ready IN (0, 1))");
migrations.push(`UPDATE workflow_events SET note='Отметка при заполнении примера'
  WHERE note='Демонстрационная отметка'
  AND employee_id IN (SELECT id FROM accounts WHERE username='demo-' || id)`);

function createWorker(Response) {
/* The deployment build substitutes the route data and the two static assets. */
const routes = {"labels":{"faculty":"ППС (профессорско-преподавательский состав)","research":"ППС (профессорско-преподавательский состав)","teacher":"Педагог (колледжа или лицея)","admin":"Административно-управленческий персонал","support":"Вспомогательный персонал","facilities":"Административно-хозяйственный состав"},"statuses":{"waiting":"Ожидает выполнения предыдущего этапа","ready":"К выполнению","review":"На проверке","returned":"Возвращено","done":"Выполнено","skipped":"Не требуется"},"tasks":{"faculty":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Заявление о приёме на должность ППС по результатам конкурса","url":"https://www.fa.ru/upload/constructor/b51/8tfor38jxo29ufoe45m8r4u1957lcqjr/Forma-zayavleniya-o-prieme-na-rabotu-na-dolzhnosti-PPS-po-rezultatam-konkursa.docx"},{"label":"Заявление об оформлении трудовой книжки, если требуется","url":"https://www.fa.ru/upload/constructor/d5d/s111rskggqdad5d5mcxa231fu5g2sjj3/Forma-zayavleniya-ob-oformlenii-trudovoy-knizhki.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}],"research":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Заявление о приёме на должность научного работника по результатам конкурса","url":"https://www.fa.ru/upload/constructor/a2d/qqeb0d58ucb7k9jwnh3fr6fmya7rmgtl/Forma-zayavleniya-o-prieme-na-rabotu-nauchnogo-rabotnika-po-rezultatam-konkursa.docx"},{"label":"Заявление об оформлении трудовой книжки, если требуется","url":"https://www.fa.ru/upload/constructor/d5d/s111rskggqdad5d5mcxa231fu5g2sjj3/Forma-zayavleniya-ob-oformlenii-trudovoy-knizhki.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}],"teacher":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Заявление о приёме на должность педагогического работника","url":"https://www.fa.ru/upload/constructor/81c/253qpbax5g29dl1d4qhuhjwbac59jpp6/Forma-zayavleniya-o-prieme-na-rabotu-na-dolzhnost-pedagogicheskogo-rabotnika-_kolledzhi_-Litsey_.docx"},{"label":"Заявление об оформлении трудовой книжки, если требуется","url":"https://www.fa.ru/upload/constructor/d5d/s111rskggqdad5d5mcxa231fu5g2sjj3/Forma-zayavleniya-ob-oformlenii-trudovoy-knizhki.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}],"admin":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Листок по учёту кадров","url":"https://www.fa.ru/upload/constructor/4f0/j0fookde4agqclqlou7v0ysyz8zda40d/Blank-listka-po-uchetu-kadrov.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Согласие на обработку персональных данных","url":"https://www.fa.ru/upload/constructor/34a/2scqxjczihcd326vorpec1jkys3y5d7v/Forma-soglasiya-na-obrabotku-personalnykh-dannykh.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}],"support":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Листок по учёту кадров","url":"https://www.fa.ru/upload/constructor/4f0/j0fookde4agqclqlou7v0ysyz8zda40d/Blank-listka-po-uchetu-kadrov.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Согласие на обработку персональных данных","url":"https://www.fa.ru/upload/constructor/34a/2scqxjczihcd326vorpec1jkys3y5d7v/Forma-soglasiya-na-obrabotku-personalnykh-dannykh.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}],"facilities":[{"code":"documents","position":1,"title":"Заявление и комплект документов","description":"Скачайте нужные бланки и подготовьте комплект по перечню университета.","status":"ready","resources":[{"label":"Листок по учёту кадров","url":"https://www.fa.ru/upload/constructor/4f0/j0fookde4agqclqlou7v0ysyz8zda40d/Blank-listka-po-uchetu-kadrov.doc"},{"label":"Бланк автобиографии","url":"https://www.fa.ru/upload/constructor/6fe/o9d3p72pgg6vjohh4c7ey5s6iag4y6nq/Blank_avtobiografii.doc"},{"label":"Согласие на обработку персональных данных","url":"https://www.fa.ru/upload/constructor/34a/2scqxjczihcd326vorpec1jkys3y5d7v/Forma-soglasiya-na-obrabotku-personalnykh-dannykh.doc"},{"label":"Перечень документов на сайте университета","url":"https://www.fa.ru/employee/applying/npr/"}]},{"code":"military","position":2,"title":"Воинский учёт","description":"Уточните порядок оформления во Втором отделе.","status":"waiting","resources":[]},{"code":"medical","position":3,"title":"Предварительный медосмотр","description":"Пройдите медосмотр и получите подтверждение заключения.","status":"waiting","resources":[{"label":"Клиника «Индивита»","url":"https://klinikaindivita.ru/"}]},{"code":"safety","position":4,"title":"Инструктаж по охране труда","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"fire","position":5,"title":"Инструктаж по пожарной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"info","position":6,"title":"Инструктаж по информационной безопасности","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"civil","position":7,"title":"Инструктаж по гражданской обороне","description":"Пройдите инструктаж у ответственного специалиста.","status":"waiting","resources":[]},{"code":"contract","position":8,"title":"Подписание трудового договора","description":"Подпишите трудовой договор в УКО.","status":"waiting","resources":[]},{"code":"order","position":9,"title":"Ознакомление с приказом о приёме","description":"Ознакомьтесь с приказом о приёме в УКО.","status":"waiting","resources":[]},{"code":"account","position":10,"title":"Рабочая учётная запись","description":"Кадровик УКО подтверждает готовность рабочей учётной записи.","status":"waiting","resources":[]},{"code":"card","position":11,"title":"Кампусная карта","description":"Кадровик УКО отмечает готовность кампусной карты.","status":"waiting","resources":[]},{"code":"payroll","position":12,"title":"Оформление получения заработной платы","description":"Кадровик УКО отмечает оформление получения заработной платы.","status":"waiting","resources":[]}]}};
const css = ":root {\n  color-scheme: light;\n  --ink: #17283e;\n  --muted: #54647a;\n  --primary: #2052a0;\n  --primary-dark: #153c79;\n  --line: #dce5ef;\n  --surface: #fff;\n  --background: #f3f6fb;\n  font-family: \"Inter\", \"Segoe UI\", system-ui, sans-serif;\n  color: var(--ink);\n  background: var(--background);\n}\n* { box-sizing: border-box; }\nbody { margin: 0; min-height: 100vh; }\na { color: var(--primary); }\nbutton, input, select { font: inherit; }\nbutton { cursor: pointer; }\n:focus-visible { outline: 3px solid #366dcb; outline-offset: 3px; }\n.skip { position: absolute; left: 1rem; top: -5rem; z-index: 1; background: white; padding: .8rem; }\n.skip:focus { top: 1rem; }\n.topbar { background: white; border-bottom: 1px solid var(--line); }\n.topbar-inner { max-width: 1200px; padding: 1rem 2rem; margin: auto; min-height: 76px; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }\n.brand { display: inline-flex; gap: .75rem; align-items: center; text-decoration: none; color: var(--ink); }\n.brand-mark { width: 43px; height: 43px; display: grid; place-items: center; border-radius: 12px; background: #193763; color: white; font-weight: 750; letter-spacing: -.05em; }\n.brand strong, .brand small { display: block; }\n.brand small { margin-top: .13rem; color: var(--muted); font-size: .76rem; }\n.container { width: min(1200px, 100%); margin: 0 auto; padding: 2.5rem 2rem 4rem; }\n.narrow { width: min(720px, 100%); }\n.login-layout { display: grid; grid-template-columns: 1.15fr 1fr; max-width: 1020px; align-items: stretch; margin-top: clamp(0rem, 5vw, 3.5rem); gap: 1.15rem; }\n.intro { border-radius: 22px; background: linear-gradient(140deg, #102746, #214f87); color: white; padding: clamp(1.5rem, 5vw, 3.1rem); display: flex; flex-direction: column; justify-content: center; }\n.intro h1 { font-size: clamp(2.15rem, 5vw, 3.25rem); max-width: 12ch; }\n.intro p { margin: 1rem 0 2.15rem; color: #e2edfa; max-width: 31ch; line-height: 1.6; }\n.intro-path { display: flex; align-items: center; gap: .35rem; }\n.intro-path span { width: 12px; height: 12px; border: 2px solid #9cc4fa; border-radius: 50%; }\n.intro-path span:first-child { background: #c1dcff; }\n.intro-path i { width: 2.3rem; height: 1px; background: #7e9fc9; }\n.panel { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; box-shadow: 0 4px 16px #132f5610; min-width: 0; }\n.login-panel, .form-panel, .route-panel { padding: clamp(1.1rem, 4vw, 2rem); }\n.login-panel { padding-block: 2.4rem; }\n.page-heading { margin: .25rem 0 1.7rem; }\n.heading-action { display: flex; justify-content: space-between; gap: 1rem; align-items: end; }\n.kicker { margin: 0 0 .45rem; color: var(--primary-dark); font-size: .81rem; font-weight: 720; letter-spacing: .07em; text-transform: uppercase; }\nh1, h2, h3 { margin: 0; line-height: 1.16; }\nh1 { font-size: clamp(2rem, 4.4vw, 3rem); letter-spacing: -.045em; }\nh2 { font-size: 1.35rem; letter-spacing: -.025em; }\nh3 { font-size: 1rem; }\np { line-height: 1.5; }\n.muted { color: var(--muted); margin: .65rem 0 0; }\n.login-panel > p { margin-bottom: 1.6rem; }\n.quick-employee { display: grid; gap: .75rem; margin-top: 1.35rem; padding-top: 1.1rem; border-top: 1px solid var(--line); }\n.quick-employee p { margin: 0; }\n.login-panel > .demo-credentials { margin: .85rem 0 0; font-size: .85rem; }\n.button { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; min-height: 42px; padding: .65rem 1rem; border: 1px solid transparent; border-radius: 10px; text-decoration: none; font-weight: 650; text-align: center; line-height: 1.25; }\n.button-primary { color: white; background: var(--primary); }\n.button-primary:hover { background: var(--primary-dark); }\n.button-outline { background: white; color: var(--primary-dark); border-color: var(--line); }\n.button-outline:hover { background: #edf4ff; }\n.button[hidden] { display: none; }\n.full { width: 100%; }\n.stack { display: grid; gap: 1rem; }\n.actions { display: flex; gap: .65rem; flex-wrap: wrap; margin-top: .2rem; }\n.field { display: grid; gap: .35rem; min-width: 0; }\n.field label { font-size: .91rem; font-weight: 650; }\ninput, select { width: 100%; min-width: 0; min-height: 44px; padding: .65rem .75rem; border: 1px solid #b9c9dd; border-radius: 9px; color: var(--ink); background: white; }\ninput::placeholder { color: #61728b; }\n.help { font-size: .82rem; color: var(--muted); line-height: 1.45; }\n.help ul, .errorlist { margin: .25rem 0 0; padding-left: 1.25rem; }\n.errorlist { font-size: .86rem; color: #a32023; }\n.form-errors { background: #fff1f0; border-radius: 8px; padding: .65rem; }\n.back { display: inline-block; margin-bottom: 1rem; text-decoration-thickness: 1px; text-underline-offset: .18em; }\n.panel-heading { padding: 1.2rem 1.45rem; border-bottom: 1px solid var(--line); }\n.empty { padding: .75rem 1.45rem 1.5rem; }\n.table-wrap { overflow-x: auto; }\ntable { width: 100%; border-collapse: collapse; text-align: left; }\nth, td { padding: .9rem 1.45rem; }\nth { background: #f8fafd; color: var(--muted); font-size: .82rem; }\ntd { border-top: 1px solid var(--line); font-size: .9rem; }\ntd small { display: block; color: var(--muted); margin-top: .2rem; }\n.credentials { margin: 1.5rem 0; display: grid; gap: .9rem; }\n.credentials div { padding: .85rem 1rem; border-radius: 10px; background: #eff4fc; }\n.credentials dt { color: var(--muted); font-size: .84rem; margin-bottom: .2rem; }\n.credentials dd { margin: 0; overflow-wrap: anywhere; }\n.copy-feedback:empty { display: none; }\n.checklist-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(245px, 305px); gap: 1.15rem; align-items: start; }\n.task-list { margin: 0; padding: 0; list-style: none; }\n.task-row { border-bottom: 1px solid var(--line); padding: 1rem 1.35rem; display: grid; grid-template-columns: 2rem minmax(0, 1fr) minmax(105px, 157px); gap: .8rem; align-items: start; }\n.task-row:last-child { border-bottom: 0; }\n.task-current { background: #f4f8ff; }\n.task-number { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: #eaf0f8; color: #395374; font-weight: 600; font-size: .83rem; }\n.task-current .task-number { background: var(--primary); color: white; }\n.task-body h3 { padding-top: .24rem; }\n.task-body p { font-size: .88rem; color: var(--muted); margin: .3rem 0 0; }\n.task-status { text-align: right; }\n.status { display: inline-block; padding: .24rem .55rem; background: #eef2f8; color: #46566b; border-radius: 8px; font-size: .75rem; line-height: 1.35; font-weight: 650; }\n.status-ready { background: #deebff; color: #174e9e; }\n.status-done { background: #dff3e8; color: #405947; }\n.status-skipped { background: #f1f0f3; color: #53505f; }\n.resource-list { display: grid; gap: .35rem; list-style: none; padding: 0; margin: .8rem 0 .15rem; }\n.resource-list a { font-size: .88rem; text-underline-offset: .15em; }\n.route-panel .muted, .progress-label { font-size: .9rem; }\n.progress-label { margin: 1.4rem 0 .35rem; }\nprogress { width: 100%; height: 9px; accent-color: var(--primary); vertical-align: top; }\n.next-step { border-top: 1px solid var(--line); padding-top: 1rem; margin-top: .95rem; }\n.next-step p { margin: .35rem 0 0; font-size: .9rem; color: var(--muted); }\n@media (max-width: 850px) {\n  .checklist-layout { grid-template-columns: 1fr; }\n  .route-panel { grid-row: 1; }\n  .login-layout { max-width: 670px; grid-template-columns: 1fr; }\n}\n@media (max-width: 550px) {\n  .container, .topbar-inner { padding-left: 1rem; padding-right: 1rem; }\n  .container { padding-top: 1.65rem; }\n  .heading-action { align-items: start; flex-direction: column; }\n  .task-row { grid-template-columns: 1.7rem minmax(0, 1fr); padding: .8rem .85rem; gap: .35rem .65rem; }\n  .task-status { grid-column: 2; text-align: left; }\n  td, th { padding: .65rem .85rem; }\n}\ntextarea { font: inherit; width: 100%; padding: .65rem .75rem; border: 1px solid #b9c9dd; border-radius: 9px; color: var(--ink); resize: vertical; }\nsummary { color: var(--primary-dark); cursor: pointer; }\nfieldset { border: 1px solid var(--line); border-radius: 10px; padding: 1rem; margin: 0; min-width: 0; }\nlegend { font-weight: 650; }\n.staff-nav, .section-links { display: flex; flex-wrap: wrap; gap: .75rem 1.15rem; margin: 0 0 1.45rem; }\n.staff-nav a, .section-links a { text-underline-offset: .17em; }\n.section-links a[aria-current=\"page\"] { color: var(--ink); font-weight: 700; }\n.task-body h3 a { color: var(--primary-dark); text-underline-offset: .16em; }\n.staff-tasks, .events { list-style: none; margin: .8rem 0 0; padding: 0; }\n.staff-tasks li, .events li { padding: .75rem 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }\n.staff-tasks li > .status { margin-inline-start: .45rem; }\n.events li small { display: block; color: var(--muted); margin-top: .2rem; }\n.message-text { white-space: pre-wrap; overflow-wrap: anywhere; }\n.file-slot { padding: .9rem 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }\nfieldset.file-slot { padding: 1rem; }\n.file-name { margin: .65rem 0 .4rem; }\n.upload-form { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: .65rem; margin-top: .7rem; }\n.check-option { display: flex; gap: .55rem; align-items: flex-start; margin: .55rem 0; }\n.check-option input { width: 1rem; min-height: 1rem; margin-top: .25rem; flex-shrink: 0; }\n.return-note { margin-bottom: 1rem; border-color: #efc6a9; }\n.status-review { background: #e7e8ff; color: #32308b; }\n.status-returned { background: #fff1e0; color: #854414; }\n.location-info { margin-top: .65rem; }\n.location-info p { margin: .25rem 0; }\n.sr-only { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }\n@media (max-width: 550px) { .upload-form { grid-template-columns: 1fr; } }\n.filter-form { margin-top: 1rem; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)) max-content; gap: .75rem; align-items: end; }\n@media (max-width: 650px) { .filter-form { grid-template-columns: 1fr; } }\n.demo-banner { margin-bottom: 1.15rem; display: flex; gap: .75rem; align-items: center; flex-wrap: wrap; padding: .8rem 1rem; border: 1px solid #c5d6ec; border-radius: 12px; background: #eaf2fe; }\n.demo-banner a { font-weight: 750; }\n.demo-banner span { color: var(--muted); }\n.demo-banner form { margin-inline-start: auto; display: flex; flex-wrap: wrap; gap: .5rem; }\n.demo-banner select { width: auto; }\n.demo-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 1rem; }\n.demo-grid .intro h2 { font-size: clamp(1.7rem, 3.8vw, 2.45rem); }\n.demo-grid .intro p { max-width: 46ch; }\n.demo-steps ol { margin: 1rem 0 0; padding-inline-start: 1.35rem; }\n.demo-steps li { padding: .35rem 0 .45rem .25rem; line-height: 1.55; }\n.demo-sample { display: grid; gap: .45rem; border-top: 1px solid var(--line); padding-top: .75rem; }\n.demo-sample span, .demo-sample small { color: var(--muted); }\n.demo-roles, .demo-reset { margin-top: 1rem; }\n.demo-role-preview { columns: 2; padding-inline-start: 1.15rem; line-height: 1.6; }\n.demo-role-preview li { break-inside: avoid; margin-bottom: .28rem; }\n.role-list { display: flex; flex-wrap: wrap; gap: .65rem; margin-top: .95rem; }\n@media (max-width: 750px) {\n  .demo-grid { grid-template-columns: 1fr; }\n  .demo-banner form { margin-inline-start: 0; }\n}\n\n:root {\n  --ink: #322c28;\n  --muted: #60544c;\n  --primary: #6d594f;\n  --primary-dark: #524037;\n  --line: #e4d8cb;\n  --surface: #fffcf6;\n  --background: #f6f0e7;\n  --soft: #f1e7de;\n  --warm-glow:\n    radial-gradient(ellipse 96% 152% at 33% -54%, #f0e5d7 66%, #faeddb 72%, #fffbf0 74%, #ecdfcd 79%, transparent 91%),\n    radial-gradient(ellipse at 92% 84%, #e0dfd0, transparent 56%),\n    radial-gradient(ellipse at 10% 12%, #eddfdb, transparent 70%),\n    linear-gradient(138deg, #f1e8dc, #e0d2c0);\n}\n.brand-mark { background: var(--primary-dark); border-radius: 10px; }\n.topbar-inner { min-height: 67px; }\n.container { width: min(1120px, 100%); }\n.narrow { width: min(720px, 100%); }\n.panel { box-shadow: 0 3px 14px #4e391008; }\n.topbar, .demo-banner, .cabin-menu, .button-outline { background: var(--surface); }\n.intro { background: var(--warm-glow); color: var(--ink); }\n.intro p { color: var(--muted); }\n.intro-path span { border-color: #a48c94; }\n.intro-path span:first-child { background: #e8d2d3; }\n.intro-path i { background: #b5a0a4; }\n.button-outline:hover { background: var(--soft); }\n.button:focus-visible, a:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline-color: var(--primary); }\n.kicker, .eyebrow { color: var(--primary-dark); letter-spacing: .075em; font-weight: 750; font-size: .77rem; text-transform: uppercase; }\n.eyebrow { margin: 0; }\n.demo-banner { padding: .6rem .8rem; background: var(--surface); border-color: var(--line); }\n.demo-banner select, .demo-banner button { min-height: 36px; padding: .35rem .65rem; }\n.welcome-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 255px); gap: 1.65rem; align-items: center; padding: clamp(1.35rem, 5vw, 2.8rem); background: var(--warm-glow); border: 1px solid var(--line); border-radius: 20px; margin-bottom: 1.4rem; }\n.welcome-hero h1 { font-size: clamp(2.2rem, 5vw, 3.65rem); letter-spacing: -.06em; }\n.welcome-hero p { color: var(--muted); max-width: 53ch; }\n.welcome-hero > div:first-child > p:not(.kicker) { margin: .85rem 0 1.15rem; }\n.welcome-date { border-radius: 14px; padding: 1.08rem; background: #fff9; border: 1px solid #e8dad4; }\n.welcome-date span, .welcome-date strong { display: block; }\n.welcome-date span { color: var(--primary-dark); font-size: .87rem; font-weight: 660; }\n.welcome-date strong { font-size: 1.32rem; margin-top: .25rem; }\n.welcome-date p { font-size: .88rem; margin-bottom: 0; }\n.demo-profile-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .9rem; }\n.demo-routes { scroll-margin-top: 1rem; }\n.demo-routes .page-heading { margin-top: 1.75rem; margin-bottom: .95rem; }\n.demo-sample { display: grid; align-content: start; gap: .65rem; border: 1px solid var(--line); }\n.demo-sample h3 { font-size: 1.32rem; }\n.demo-sample p { margin: 0; }\n.demo-sample .muted { min-height: 3em; font-size: .9rem; }\n.demo-sample form { margin-top: .35rem; }\n.sample-progress, .metric { display: flex; flex-wrap: wrap; align-items: baseline; gap: .45rem .8rem; }\n.sample-progress strong { font-size: 1.25rem; }\n.sample-progress span { color: var(--muted); font-size: .82rem; }\n.entry-stages { padding-inline-start: 1.1rem; margin-bottom: 0; color: var(--primary-dark); }\n.entry-stages li { margin-bottom: .32rem; }\n.demo-support-grid, .prep-grid, .route-overview { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .9rem; }\n.demo-support-grid { margin-top: .9rem; }\n.demo-steps ol { margin-bottom: 0; }\n.employee-nav { display: flex; flex-wrap: wrap; gap: .35rem 1rem; border-bottom: 1px solid var(--line); margin-bottom: 1.35rem; }\n.employee-nav a { display: block; text-decoration: none; padding: .65rem .15rem; color: var(--muted); border-bottom: 2px solid transparent; }\n.employee-nav a[aria-current=\"page\"] { color: var(--primary-dark); border-color: var(--primary); font-weight: 700; }\n.prep-list { list-style: none; margin: .85rem 0 0; padding: 0; }\n.prep-list li { padding: .68rem 0; border-top: 1px solid var(--line); display: grid; gap: .25rem; }\n.prep-list span { color: var(--muted); line-height: 1.5; }\n.route-overview { margin-bottom: 1rem; }\n.metric { margin: .55rem 0; }\n.metric strong { font-size: clamp(2rem, 5vw, 3rem); color: var(--primary-dark); letter-spacing: -.065em; }\n.metric span { color: var(--muted); }\n.route-progress p.muted { margin-top: .7rem; }\nprogress { appearance: none; border: none; border-radius: 100px; overflow: hidden; background: #ebe2df; color: var(--primary); height: 8px; }\nprogress::-webkit-progress-bar { background: #ebe2df; }\nprogress::-webkit-progress-value { background: var(--primary); border-radius: 100px; }\nprogress::-moz-progress-bar { background: var(--primary); border-radius: 100px; }\n.next-card { background: #f9f2e9; }\n.next-card h2 { margin-top: .35rem; }\n.next-card .button { margin-top: .85rem; }\n.phase-nav { margin: .8rem 0 1.15rem; }\n.phase-nav ol { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: .5rem; list-style: none; margin: 0; padding: 0; }\n.phase-nav a { display: flex; gap: .5rem; align-items: center; padding: .55rem .65rem; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; height: 100%; color: var(--ink); text-decoration: none; line-height: 1.25; }\n.phase-nav a[aria-current=\"step\"] { border-color: #b6a2ae; background: var(--soft); }\n.phase-nav strong, .phase-nav small { display: block; }\n.phase-nav strong { font-size: .83rem; }\n.phase-nav small { color: var(--muted); font-size: .75rem; margin-top: .2rem; }\n.phase-number { width: 23px; height: 23px; display: grid; place-items: center; border-radius: 50%; background: #eee4e1; flex-shrink: 0; font-size: .77rem; font-weight: 750; }\n.phase-done .phase-number, a[aria-current=\"step\"] .phase-number { background: var(--primary); color: #fff; }\n.phase-sections { display: grid; gap: .85rem; }\n.phase-panel { scroll-margin-top: 1rem; }\n.phase-heading { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .4rem; align-items: baseline; }\n.phase-heading span { font-size: .85rem; color: var(--muted); }\n.phase-panel .task-row { grid-template-columns: 1.25rem minmax(0,1fr) 11rem; align-items: start; }\n.task-mark { display: grid; place-items: center; width: 16px; height: 16px; margin-top: .35rem; border-radius: 50%; border: 2px solid #b8a5b1; font-size: .73rem; font-weight: 750; }\n.task-mark-ready, .task-mark-review { border-color: var(--primary); }\n.task-mark-ready { box-shadow: inset 0 0 0 2px #fff; background: #a48a97; }\n.task-mark-done { border-color: var(--primary); background: var(--primary); color: white; }\n.task-mark-returned { border-color: #b36629; color: #88450e; }\n.task-current { background: #faf2ef; }\n.task-owner { font-weight: 650; color: var(--muted); }\n.task-resources { margin-top: .55rem; font-size: .88rem; }\n.status-ready { background: #f1e2e5; color: #5d404e; }\n.status-done { background: #e7ebdf; color: #405947; }\n.status-review { background: #e6ebed; color: #415768; }\n.date-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }\n@media (max-width: 760px) {\n  .demo-profile-grid { grid-template-columns: 1fr; }\n  .demo-sample .muted { min-height: 0; }\n  .welcome-hero { grid-template-columns: minmax(0, 1fr); gap: 1rem; }\n  .phase-nav ol { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (max-width: 550px) {\n  .route-overview, .demo-support-grid, .prep-grid, .date-fields { grid-template-columns: minmax(0, 1fr); }\n  .phase-panel .task-row { grid-template-columns: 1.1rem minmax(0, 1fr); }\n}\n\n.wizard-layout { width: min(810px, 100%); }\n.wizard-progress { padding: .85rem 1rem; margin-bottom: 1.3rem; }\n.wizard-progress-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .55rem; margin-bottom: .6rem; }\n.wizard-progress-top strong { display: block; margin-top: .2rem; }\n.wizard-progress-top a { font-size: .9rem; }\n.wizard-progress > p { font-size: .83rem; }\n.wizard-footer { padding: 1rem 0 0; margin-top: 1.15rem; border-top: 1px solid var(--line); }\n.wizard-footer .muted { font-size: .9rem; margin: 0 0 .7rem; }\n.wizard-actions { display: flex; justify-content: space-between; gap: .6rem; }\n.overview-wizard { display: flex; gap: .55rem .8rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }\n.overview-wizard span { color: var(--muted); font-size: .9rem; }\n\n.cabin-shell { display: grid; grid-template-columns: minmax(165px, 220px) minmax(0, 1fr); align-items: start; max-width: 1340px; margin-inline: auto; }\n.cabin-sidebar { padding: 2rem .5rem 1rem 1.5rem; }\n.cabin-menu { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }\n.cabin-menu summary { padding: .8rem 1rem; font-weight: 720; }\n.cabin-menu nav { display: grid; padding: 0 .45rem .45rem; gap: .1rem; }\n.cabin-menu nav a { display: block; padding: .55rem .65rem; border-radius: 8px; color: var(--ink); text-decoration: none; font-size: .87rem; }\n.cabin-menu nav a:hover, .cabin-menu nav a:focus-visible { background: var(--soft); color: var(--primary-dark); }\n.cabin-shell .container { max-width: 100%; }\n.analytics-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .85rem; margin-bottom: 1rem; }\n.events li .status { margin-inline-start: .45rem; }\n@media (max-width: 1000px) { .analytics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }\n@media (max-width: 760px) {\n  .cabin-shell { display: block; }\n  .cabin-sidebar { padding: .75rem 1rem 0; }\n  .cabin-menu nav { display: flex; flex-wrap: wrap; }\n  .cabin-menu nav a { min-height: 36px; }\n}\n\n/* The demo opens on a continuous grid with the route status as the focal point. */\n.demo-hero {\n  gap: 0;\n  grid-template-columns: minmax(0, 1fr) clamp(220px, 30vw, 350px);\n  padding: 0;\n  border-radius: 22px;\n  overflow: hidden;\n  background: var(--warm-glow);\n}\n.demo-hero-main { min-width: 0; padding: clamp(1.5rem, 5vw, 3.75rem); }\n.demo-hero h1 { max-width: 13ch; font-size: clamp(2.45rem, 7vw, 5.3rem); line-height: .96; letter-spacing: -.075em; }\n.demo-hero .kicker { margin-bottom: 1.1rem; }\n.demo-hero .demo-hero-main > p:not(.kicker) { max-width: 37ch; margin-block: 1.35rem 1.65rem; }\n.demo-hero-summary {\n  min-width: 0;\n  align-self: stretch;\n  display: flex;\n  flex-direction: column;\n  justify-content: flex-end;\n  padding: clamp(1.5rem, 4vw, 2.8rem);\n  border: 0;\n  border-left: 1px solid var(--line);\n  border-radius: 0;\n  background: linear-gradient(155deg, #f9efe53b, #f0eee178);\n}\n.demo-hero-summary strong { margin: 0; color: var(--primary-dark); font-size: clamp(4rem, 12vw, 9rem); line-height: .92; letter-spacing: -.085em; }\n.demo-hero-summary span { margin-top: .55rem; font-size: 1rem; }\n.demo-profile-grid { gap: .75rem; }\n.demo-profile-grid > .panel { border-radius: 13px; }\n.demo-sample { grid-template-rows: minmax(2.5rem, auto) auto 1fr auto auto auto; padding: clamp(1rem, 2.5vw, 1.65rem); }\n.demo-sample .eyebrow { overflow-wrap: anywhere; }\n.demo-sample .muted { min-height: 0; }\n.demo-profile-meta { display: grid; align-content: start; gap: .15rem; }\n.demo-sample .sample-progress { margin-top: .5rem; gap: .3rem .6rem; }\n.demo-sample .sample-progress strong { font-size: clamp(1.65rem, 4vw, 2.1rem); color: var(--primary-dark); letter-spacing: -.06em; }\n.demo-sample progress { width: 100%; }\n.demo-routes .heading-action { align-items: center; flex-wrap: wrap; }\n.demo-route-intro { margin: 0 0 1rem; }\n.demo-profile-meta .demo-owner { margin-top: .32rem; }\n.demo-reset summary { cursor: pointer; color: var(--primary-dark); }\n@media (max-width: 720px) {\n  .demo-banner form { display: grid; width: 100%; grid-template-columns: minmax(0, 1fr) auto; }\n  .demo-banner select { width: 100%; }\n  .demo-hero { grid-template-columns: minmax(0, 1fr); gap: 0; background-size: 135% 100%; background-position: center; }\n  .demo-hero-summary { flex-direction: row; align-items: baseline; justify-content: flex-start; gap: .65rem; border-left: 0; border-top: 1px solid var(--line); }\n  .demo-hero-summary strong { font-size: 2.5rem; }\n  .demo-sample { grid-template-rows: auto; }\n}\n\n/* Scoped HR desks; muted, accessible pastel palette. */\n.hr-scope { margin-top: .9rem; font-size: .85rem; }\n.hr-scope-tags { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .4rem; }\n.hr-scope-tags span { border: 1px solid var(--line); padding: .3rem .6rem; border-radius: 6px; background: var(--surface); color: var(--muted); }\n\n:root{--ink:#203b2e;--muted:#51655a;--primary:#276044;--primary-dark:#17452e;--line:#dce7dc;--surface:#fff;--background:#f6faf5;--soft:#edf5e9;font-family:\"Oktah Round\", \"Segoe UI\", Arial, sans-serif;background:var(--background);color:var(--ink)}\nbody,.cabin-shell,.container{background:#f6faf5;color:var(--ink)}\nh1,h2,h3{font-family:\"Minipax\",Georgia,serif;font-weight:400;letter-spacing:-.02em}\n.topbar,.panel,.cabin-sidebar,.demo-banner,.demo-sample{background:#fff;border-color:#dce7dc}\n.welcome-hero,.intro,.demo-hero{background:linear-gradient(130deg,#e1efdf,#fff3c7);color:#203b2e}\n.intro p,.welcome-hero p{color:#51655a}.brand-mark,.button-primary{background:#276044!important;color:#fff!important;border-color:#276044!important}\n.button-outline{background:#fff;color:#276044;border-color:#cddacc}.button-primary:hover{background:#17452e!important}\nprogress{accent-color:#47855c}progress::-webkit-progress-value{background:#47855c!important}progress::-moz-progress-bar{background:#47855c!important}\n.status-done,.good{color:#20613b!important;background:#e6f4e8}.status-returned,.late{color:#a12727!important;background:#fce8e7}.status-ready,.status-review{background:#fff1b8;color:#685515}\n.filter-form{display:flex;flex-wrap:wrap;gap:.6rem;align-items:end}.filter-form .field{min-width:120px;flex:1}.filter-form select,.filter-form input{width:100%}.roster progress{display:block;width:85px}\n";
const copyScript = "const button = document.querySelector(\"#copy-credentials\");\n\nif (button && navigator.clipboard) {\n  button.hidden = false;\n  button.addEventListener(\"click\", async () => {\n    const url = document.querySelector(\"#issued-url\").textContent;\n    const login = document.querySelector(\"#issued-login\").textContent;\n    const password = document.querySelector(\"#issued-password\").textContent;\n    const feedback = document.querySelector(\"#copy-feedback\");\n    try {\n      await navigator.clipboard.writeText(`Вход: ${url}\\nЛогин: ${login}\\nВременный пароль: ${password}`);\n      feedback.textContent = \"Данные скопированы.\";\n    } catch {\n      feedback.textContent = \"Выделите логин и пароль и скопируйте их вручную.\";\n    }\n  });\n}\n";

const hrLogin = "kadry-demo";
const browserDemoUko = { username: "uko-demo", password: "Uko-Demo-2026" };
const sessionCookie = "__Host-pps-session";
const sessionDuration = 8 * 60 * 60;
const iterations = 100000;
const dummyHash = `${"0".repeat(32)}:${"0".repeat(64)}`;
const encoder = new TextEncoder();

const sharedHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function html(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function page(title, content, { account, layout = "", status = 200, headers = {} } = {}) {
  const cabin = account && !account.must_change;
  const signOut = account ? '<form method="post" action="/sign-out/"><button class="button button-outline">Выйти</button></form>' : "";
  return new Response(`<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(title)} · Онбординг ППС</title><link rel="stylesheet" href="/static/intake/app.css"><script defer src="/static/intake/app.js"><\/script>
</head><body><a class="skip" href="#main">Перейти к содержимому</a>
<header class="topbar"><div class="topbar-inner">
<a class="brand" href="${account ? landing(account) : "/sign-in/"}"><span class="brand-mark" aria-hidden="true">ФУ</span><span><strong>Онбординг ППС</strong><small>Финансовый университет при Правительстве РФ</small></span></a>
${signOut}</div></header>
${cabin ? `<div class="cabin-shell"><aside class="cabin-sidebar">${cabinNavigation(account)}</aside>` : ""}<main id="main" class="container ${layout}">${content}</main>${cabin ? "</div>" : ""}</body></html>`, {
    status,
    headers: { ...sharedHeaders, "Content-Type": "text/html; charset=utf-8", ...headers },
  });
}

function redirect(location, cookie) {
  const headers = { ...sharedHeaders, Location: location };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(null, { status: 303, headers });
}

function problem(title, description, status, account, headers) {
  return page(title, `<div class="page-heading"><h1>${html(title)}</h1><p class="muted">${html(description)}</p></div>
<a class="button button-outline" href="/sign-in/">На страницу входа</a>`, { status, account, headers, layout: "narrow" });
}

function errorMessage(message) {
  return message ? `<p class="form-errors errorlist" role="alert">${html(message)}</p>` : "";
}

function field(name, label, { type = "text", autocomplete, min, max = 150, value = "", pattern, inputMode, hint } = {}) {
  return `<div class="field"><label for="${name}">${label}</label>
<input id="${name}" name="${name}" type="${type}" value="${html(value)}" maxlength="${max}" ${min ? `minlength="${min}"` : ""} ${autocomplete ? `autocomplete="${autocomplete}"` : ""}${pattern ? ` pattern="${pattern}"` : ""}${inputMode ? ` inputmode="${inputMode}"` : ""}${hint ? ` aria-describedby="${name}-hint"` : ""} required>
${hint ? `<small id="${name}-hint" class="help">Для входа в УКО · <code>${html(hint)}</code></small>` : ""}</div>`;
}

function passwordPage(account, message, status = 200) {
  return page("Первый вход", `<div class="page-heading"><p class="kicker">Первый вход</p><h1>Задайте новый пароль</h1>
<p class="muted">После смены временного пароля откроется ваш чек-лист оформления.</p></div>
<form action="/employee/password/" method="post" class="panel form-panel stack">${errorMessage(message)}
${field("old_password", "Временный пароль", { type: "password", autocomplete: "current-password", max: 128 })}
${field("new_password", "Новый пароль", { type: "password", autocomplete: "new-password", min: 12, max: 128 })}
<p class="help">Минимум 12 символов.</p>
${field("confirmation", "Подтверждение нового пароля", { type: "password", autocomplete: "new-password", min: 12, max: 128 })}
<div><button class="button button-primary">Сохранить и открыть чек-лист</button></div></form>`, { account, layout: "narrow", status });
}

const outsidePps = " · вне рамок ВКР";
function selectableCategories(labels) {
  return Object.fromEntries(Object.entries(labels).filter(([key]) => key !== "research")
    .map(([key, label]) => [key, key === "faculty" ? label : label + outsidePps]));
}

function shiftDay(day, offset) {
  if (!day || !validDay(day)) return "";
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

const ppsRoute = employee => ["faculty", "research"].includes(employee.route_type);

function stageDue(employee, task) {
  if (ppsRoute(employee)) {
    if (!["ready", "returned"].includes(task.status)) return "";
    if ([11, 12].includes(task.position) && task.employee_reported === 1) return "";
    const openedAt = task.clock_started_at || employee.created_at;
    if (!openedAt) return "";
    const days = task.status !== "returned" && [1, 2, 3, 4, 5, 6, 7].includes(task.position) ? 7 : 5;
    return shiftDay(moscowDay(new Date(openedAt)), days);
  }
  const offsets = { 1: -5, 2: -3, 3: -2, 4: -1, 5: -1, 6: -1, 7: -1, 14: -1, 8: -1, 9: 0, 10: 2, 11: 3, 12: 5 };
  return shiftDay(employee.start_date, offsets[task.position] ?? 0);
}

const deadlinePassed = (day, today = moscowDay()) => Boolean(day && day < today);

function deadlineText(day) {
  if (!day) return "";
  const remaining = Math.round((Date.parse(day) - Date.parse(moscowDay())) / 86400000);
  const number = Math.abs(remaining);
  const unit = new Intl.PluralRules("ru").select(number);
  const count = number + " " + ({ one: "день", few: "дня", many: "дней", other: "дня" })[unit];
  const note = remaining === 0 ? "сегодня" : remaining < 0 ? "просрочено на " + count : "осталось " + count;
  return "до " + businessDay(day) + " · " + note;
}

function deadlineBadge(day) {
  return `<span class="status ${deadlinePassed(day) ? "late" : "status-waiting"}">Срок: ${deadlineText(day)}</span>`;
}

function stageTitle(employee, task) {
  return task.title || (task.position === 14 ? localRulesTask.title :
    routes.tasks[employee.route_type]?.find(item => item.position === task.position)?.title) || "Этап оформления";
}

function stageActor(task) {
  if (task.status === "review") return "УКО";
  if (task.status === "returned" || [1, 14].includes(task.position)) return "Сотрудник";
  if (task.position === 8) return task.contract_ready ? "Сотрудник" : "УКО";
  if (task.position === 9) return "Сотрудник";
  if ([11, 12].includes(task.position) && !task.employee_reported) return task.position === 11 && !task.card_ready ? "УКО" : "Сотрудник";
  return ownerLabel(task.position);
}

function nextStage(employee, tasks) {
  const ordered = orderedEmployeeTasks(employee, tasks);
  const pick = steps => steps.find(task => task.status === "returned")
    ?? steps.find(task => task.status === "review") ?? steps.find(task => task.status === "ready")
    ?? steps.find(task => task.status === "waiting");
  const task = pick(ordered);
  return task && { task, title: stageTitle(employee, task), actor: stageActor(task), due: stageDue(employee, task) };
}

function blockedTaskNames(employee, position, tasks) {
  return (taskDependencies[position] ?? []).flatMap(dependency => {
    const task = tasks.find(item => item.position === dependency);
    return task && !["done", "skipped"].includes(visibleMilitaryTask(employee, task).status)
      ? [stageTitle(employee, task)] : [];
  });
}

function routeSummary(tasks, employee, demo) {
  const progress = routeProgress(tasks.map(task => visibleMilitaryTask(employee, task)), demo);
  const finished = progress.count > 0 && progress.done === progress.count;
  const today = moscowDay();
  const dueStages = tasks.map(task => visibleMilitaryTask(employee, task))
    .filter(task => !["done", "skipped", "waiting"].includes(task.status))
    .map(task => ({ ...task, due: stageDue(employee, task) }))
    .filter(task => task.due)
    .sort((a, b) => a.due.localeCompare(b.due) || a.position - b.position);
  const overallDue = ppsRoute(employee) ? "" : employee.due_date;
  const due_date = [overallDue, dueStages[0]?.due].filter(Boolean).sort()[0] || "";
  const lateStages = finished || employee.archived_at ? [] : dueStages.filter(task => deadlinePassed(task.due, today));
  return { ...progress, finished, due_date, lateStages,
    overdue: Boolean(lateStages.length) || (!finished && !employee.archived_at && deadlinePassed(overallDue, today)) };
}

function stageDeadlines(employee, stages) {
  return `<ul class="queue-items">${stages.map(task => `<li class="queue-item">
<a href="${taskUrl(employee, task.position)}">${html(stageTitle(employee, task))}</a>
<span class="status late">${deadlineText(task.due)}</span></li>`).join("")}</ul>`;
}

function calendarStats(employees, filters) {
  const dayMs = 86400000;
  const today = Date.parse(moscowDay() + "T00:00:00+03:00");
  const since = filters.period === "custom" && filters.from ? Date.parse(filters.from + "T00:00:00+03:00")
    : filters.period === "custom" ? 0 : today - (Number(filters.period) - 1) * dayMs;
  const end = filters.period === "custom" && filters.to ? Date.parse(filters.to + "T00:00:00+03:00") + dayMs
    : today + dayMs;
  if (since >= end) return errorMessage("Укажите дату начала не позже даты окончания.");
  const created = employees.filter(employee => employee.created_at >= since && employee.created_at < end).length;
  const finished = employees.filter(employee => employee.finished && employee.completed_at >= since && employee.completed_at < end).length;
  const unfinished = employees.filter(employee => employee.created_at < end
    && (!employee.finished || (employee.completed_at && employee.completed_at >= end))).length;
  return `<div class="analytics-grid">
<div><p>Создано за период</p><strong>${created}</strong></div>
<div><p>Завершено за период</p><strong class="status status-done">${finished}</strong></div>
<div><p>Не завершено к концу периода</p><strong>${unfinished}</strong></div>
</div>`;
}

const cabinetGuides = {
  hr: [
    ["Сводка кабинета", "Здесь видны количество сотрудников, активные онбординги, архив и средний прогресс оформления.", "uko-overview"],
    ["Требует внимания", "Выберите причину, чтобы увидеть сотрудников: просрочки, документы на проверке, заявки на пропуск или маршруты без начала больше недели.", "uko-attention"],
    ["Последние события", "Здесь появляются действия по документам, завершённые этапы и входящие уведомления.", "uko-activity"],
    ["Список сотрудников", "Откройте карточку, чтобы увидеть этапы, документы и сроки. Новый маршрут создаётся кнопкой «Добавить нового сотрудника».", "uko-roster"],
  ],
  employee: [
    ["Следующее действие", "Карточка подсказывает, что можно сделать сейчас, и открывает нужный этап. Если документы проверяет УКО, статус изменится после решения.", "employee-next"],
    ["Прогресс и этапы", "Индикатор обновляется по мере прохождения. В списке можно открыть доступный этап и посмотреть его статус.", "employee-progress"],
    ["Разовый пропуск", "По кнопке «Разовый пропуск» можно подать заявку, узнать её статус и подтвердить получение.", "employee-pass"],
  ],
};

function cabinetGuide(account, role) {
  const steps = cabinetGuides[role];
  return `<button type="button" class="button button-outline" data-open-guide>Как пользоваться</button>
<dialog class="panel cabinet-guide" data-guide-key="${html(role + ":" + account.id)}" aria-labelledby="guide-title">
<div class="stack"><div class="guide-heading"><span class="muted" data-guide-counter></span>
<form method="dialog"><button class="button button-outline" aria-label="Закрыть обзор">×</button></form></div>
<div aria-live="polite">${steps.map(([title, description, target], index) => `<section data-guide-step="${target}"${index ? " hidden" : ""}>
<h2${index ? "" : ' id="guide-title"'}>${title}</h2><p>${description}</p></section>`).join("")}</div>
<progress max="${steps.length}" value="1" aria-label="Прогресс обзора"></progress>
<div class="actions"><form method="dialog"><button class="button button-outline">Пропустить</button></form>
<button type="button" class="button button-outline" data-guide-target>Показать раздел</button>
<button type="button" class="button button-outline" data-guide-back>Назад</button>
<button type="button" class="button button-primary" data-guide-next>Далее</button></div></div></dialog>`;
}

async function staffRecentActivity(db, owner) {
  const [workflow, notices] = await Promise.all([
    db.prepare(`SELECT e.employee_id, e.action, e.occurred_at, a.full_name, t.title
      FROM workflow_events e JOIN accounts a ON a.id=e.employee_id
      JOIN onboarding_tasks t ON t.employee_id=e.employee_id AND t.position=e.position
      WHERE a.issued_by=? AND a.role='employee' AND e.action IN ('submit','return','approve','done','employee_report')
      ORDER BY e.occurred_at DESC, e.id DESC LIMIT 5`).bind(owner).all(),
    db.prepare(`SELECT title,href,created_at FROM engagement_notices
      WHERE account_id=? ORDER BY created_at DESC, id DESC LIMIT 5`).bind(owner).all(),
  ]);
  return workflow.results.map(event => ({
    title: `${event.full_name} · ${actions[event.action]} · ${event.title}`,
    href: `/staff/route/${event.employee_id}/`, created_at: event.occurred_at,
  })).concat(notices.results).sort((a, b) => b.created_at - a.created_at).slice(0, 5);
}

function staffPage(account, employees, filters, activity, justArchived) {
  const labels = account.category_labels ?? routes.labels;
  const all = employees.map(employee => {
    const tasks = parseTaskStates(employee.task_states);
    return { ...employee, ...routeSummary(tasks, employee, account.demo_access),
      next: nextStage(employee, tasks.map(task => visibleMilitaryTask(employee, task))), started: tasks.some(task => ["done", "review", "returned"].includes(task.status)) };
  });
  const views = {
    active: ["Активные онбординги", employee => !employee.archived_at],
    overdue: ["Просроченные маршруты", employee => employee.overdue],
    archive: ["Архив завершённых", employee => Boolean(employee.archived_at)],
  };
  const [, matchesView] = views[filters.view];
  const queryText = filters.q.toLocaleLowerCase("ru");
  const visible = all.filter(employee => matchesView(employee)
    && (!queryText || (employee.full_name + " " + employee.department).toLocaleLowerCase("ru").includes(queryText))
    && (!filters.category || employee.route_type === filters.category || (filters.category === "faculty" && employee.route_type === "research")));
  const date = employee => (filters.view === "archive" && employee.archived_at) || employee.created_at;
  const order = filters.order === "asc" ? 1 : -1;
  visible.sort((a, b) => {
    if (filters.sort === "deadline" && Boolean(a.due_date) !== Boolean(b.due_date)) return a.due_date ? -1 : 1;
    const comparison = filters.sort === "progress" ? a.percent - b.percent
      : filters.sort === "deadline" ? a.due_date.localeCompare(b.due_date) : date(a) - date(b);
    return order * (comparison || a.created_at - b.created_at) || a.id.localeCompare(b.id);
  });
  const pending = all.filter(employee => ["requested", "collected", "issued"].includes(employee.pass_state));
  const active = all.filter(employee => !employee.archived_at);
  const cutoff = Date.now() - 7 * 86400000;
  const attentionGroups = {
    overdue: ["Просрочки", active.filter(employee => employee.overdue)],
    review: ["Документы на проверке", active.filter(employee => employee.package_status === "review")],
    passes: ["Разовые пропуска", pending],
    idle: ["Не начали больше недели", active.filter(employee => !employee.started && employee.created_at < cutoff)],
  };
  const needsAttention = [...new Set(Object.values(attentionGroups).flatMap(([, employees]) => employees))];
  const attentionViews = { all: ["Все", needsAttention], ...attentionGroups };
  const attentionRows = attentionViews[filters.attention][1];
  const average = all.length ? Math.round(all.reduce((sum, employee) => sum + employee.percent, 0) / all.length) + "%" : "—";
  const metrics = [
    ["Сотрудники", all.length, "Всего в кабинете"],
    ["Активные онбординги", active.length, "Включая ожидающие архивации", "/staff/?view=active"],
    ["В архиве", all.length - active.length, "Перенесены сотрудниками", "/staff/?view=archive"],
    ["Средний прогресс", average, "По всем маршрутам"],
  ];
  const hidden = names => names.map(name => `<input type="hidden" name="${name}" value="${html(filters[name])}">`).join("");
  const roster = visible.length ? `<div class="table-wrap"><table><thead><tr>
<th scope="col">Сотрудник</th><th scope="col">Текущий этап</th><th scope="col">Ждёт кого</th><th scope="col">Прогресс</th><th scope="col">${filters.view === "archive" ? "Дата архивации" : "Срок и статус"}</th>
</tr></thead><tbody>${visible.map(employee => {
    const focus = filters.view === "archive" && employee.id === justArchived;
    return `<tr class="${employee.overdue ? "route-overdue" : employee.finished ? "route-completed" : ""}"${focus ? ' data-archived-row tabindex="-1"' : ""}>
<td><a href="/staff/route/${employee.id}/"><strong>${html(employee.full_name)}</strong></a><small>${html(employee.department)}${employee.position_title ? " · " + html(employee.position_title) : ""}</small></td>
<td>${employee.next && !employee.finished ? html(employee.next.title) : "—"}
${employee.lateStages.length ? `<small><a href="/staff/route/${employee.id}/">Просроченные этапы: ${employee.lateStages.length}</a></small>` : ""}</td>
<td>${employee.next && !employee.finished ? html(employee.next.actor) : "—"}</td><td><strong>${employee.percent}%</strong><progress max="100" value="${employee.percent}" aria-label="Прогресс ${html(employee.full_name)}"></progress></td>
<td>${employee.archived_at ? `<span class="status status-done">В архиве</span><small>${businessDay(moscowDay(new Date(employee.archived_at)))}</small>`
  : employee.finished ? '<span class="status status-done">Ожидает переноса в архив</span>' : `${employee.due_date ? deadlineText(employee.due_date) : "—"}${employee.overdue ? '<br><span class="status late">Просрочено</span>' : ""}`}</td>
</tr>`;
  }).join("")}</tbody></table></div>` : '<p class="empty muted">В этом списке пока нет маршрутов.</p>';
  return page("Кабинет УКО", `<header class="workspace-heading"><div>
<p class="kicker">Кабинет УКО</p><h1>Мои сотрудники</h1></div>
<div class="actions">${cabinetGuide(account, "hr")}<a class="button button-primary" href="/staff/new/">Добавить нового сотрудника</a></div></header>
<div class="stack">
<section id="uko-attention" class="panel queue-panel"><h2>Ждут моего действия</h2>
<nav class="actions attention-filters" aria-label="Фильтры задач УКО">${Object.entries(attentionViews).map(([key, [label, rows]]) => {
    const selected = key === filters.attention;
    const query = new URLSearchParams({ ...filters, attention: key });
    return `<a class="button button-${selected ? "primary" : "outline"}" href="/staff/?${html(query.toString())}"${selected ? ' aria-current="true"' : ""}>${label} · ${rows.length}</a>`;
  }).join("")}</nav>
${attentionRows.length ? `<ul class="queue-items">${attentionRows.map(employee => {
    const reason = Object.entries(attentionGroups).filter(([, [, rows]]) => rows.includes(employee)).map(([, [label]]) => label);
    const href = filters.attention === "passes" ? `/pass-request/${employee.id}/`
      : filters.attention === "review" ? `/workflow/${employee.id}/1/` : `/staff/route/${employee.id}/`;
    return `<li><div class="queue-item"><div><a href="${href}"><strong>${html(employee.full_name)}</strong></a>
<p class="muted">${html(employee.department)}</p></div><div class="actions">
${employee.lateStages.length ? `<span class="status late">Просроченные этапы: ${employee.lateStages.length}</span>`
  : employee.overdue ? `<span class="status late">Срок ${businessDay(employee.due_date)}</span>` : ""}
<span class="muted">${html(reason.join(" · "))}</span></div></div>
${employee.lateStages.length ? stageDeadlines(employee, employee.lateStages) : ""}</li>`;
  }).join("")}</ul>` : '<p class="muted">По выбранному фильтру задач нет.</p>'}</section>
<section id="uko-roster" class="panel roster" aria-labelledby="roster-title"><div class="panel-heading"><h2 id="roster-title">Сотрудники</h2>
<form class="filter-form" action="/staff/" method="get">${hidden(["stats", "period", "from", "to", "attention"])}
<div class="field"><label for="roster-search">Поиск по ФИО или кафедре</label><input id="roster-search" type="search" name="q" value="${html(filters.q)}"></div>
<div class="field"><label for="roster-view">Список</label><select id="roster-view" name="view">${Object.entries(views).map(([view,[name, match]]) => `<option value="${view}"${view === filters.view ? " selected" : ""}>${name} (${all.filter(match).length})</option>`).join("")}</select></div>
<div class="field"><label for="roster-sort">Сортировка</label><select id="roster-sort" name="sort">${options({date:filters.view === "archive" ? "По дате архивации" : "По дате создания",deadline:"По сроку оформления",progress:"По прогрессу"},"Выберите",filters.sort)}</select></div>
<div class="field"><label for="roster-order">Порядок</label><select id="roster-order" name="order">${options({desc:"По убыванию",asc:"По возрастанию"},"Выберите",filters.order)}</select></div>
<div class="field"><label for="filter_category">Категория</label><select id="filter_category" name="category">${options(selectableCategories(labels), "Все доступные категории", filters.category)}</select></div>
<button class="button button-outline">Применить фильтры</button></form></div>${roster}</section><section id="uko-overview" class="panel dash-metrics uko-metrics" aria-label="Сводка кабинета">
${metrics.map(([label, total, description, href]) => {
    const content = `<span>${label}</span><strong>${total}</strong><small>${description}</small>`;
    return href ? `<a class="dash-metric" href="${href}">${content}</a>` : `<div class="dash-metric">${content}</div>`;
  }).join("")}</section>
<details${filters.stats || filters.from || filters.to ? " open" : ""}>
<summary class="button button-outline">Календарная статистика</summary>
<div class="panel form-panel stack calendar-stats">
<form class="filter-form" action="/staff/" method="get">${hidden(["view", "sort", "order", "category", "attention", "q"])}
<input type="hidden" name="stats" value="1">
<div class="field"><label for="stats-from">С</label><input id="stats-from" type="date" name="from" value="${html(filters.from)}"></div>
<div class="field"><label for="stats-to">По</label><input id="stats-to" type="date" name="to" value="${html(filters.to)}"></div>
<button class="button button-outline">Показать статистику</button></form>${calendarStats(all, filters)}</div></details>
<section id="uko-passes" class="panel queue-panel"><h2>Заявки на разовый пропуск</h2>
${pending.length ? `<ul class="queue-items">${pending.map(employee => `<li class="queue-item">
<div><a href="/staff/route/${employee.id}/"><strong>${html(employee.full_name)}</strong></a>
<p class="muted">${html(employee.department)}</p></div>
<div class="actions">${passStatus(employee.pass_state)} <a class="button button-outline" href="/pass-request/${employee.id}/">Открыть заявку</a></div></li>`).join("")}</ul>` : '<p class="muted">Новых заявок нет.</p>'}</section>
<details id="uko-activity" class="panel queue-panel dash-activity"><summary>Последние события</summary>
${activity.length ? `<ul class="queue-items">${activity.map(event => `<li class="queue-item">
<a href="${html(event.href)}">${html(event.title)}</a><time datetime="${new Date(event.created_at).toISOString()}">${html(promptDate(event.created_at))}</time></li>`).join("")}</ul>` : '<p class="muted">Событий пока нет.</p>'}</details>
</div>`, { account });
}

function options(values, placeholder, selected) {
  return `<option value="">${placeholder}</option>` + Object.entries(values).map(([key, label]) =>
    `<option value="${html(key)}"${key === selected ? " selected" : ""}>${html(label)}</option>`).join("");
}

const fuDepartments = [
  "Административное подразделение",
  "Базовая кафедра Альфа-Банка",
  "Базовая кафедра «Банковская автоматизация и информационные технологии»",
  "Базовая кафедра «ВТБ: современная практика и технологии банковского бизнеса»",
  "Базовая кафедра «Государственно-частное партнерство»",
  "Базовая кафедра «Группа компаний Б1»",
  "Базовая кафедра «Ипотечное жилищное кредитование и финансовые инструменты рынка недвижимости»",
  "Базовая кафедра компании «Технологии Доверия»",
  "Базовая кафедра «Кэпт»",
  "Базовая кафедра Минстроя России",
  "Базовая кафедра Минтруда России «Современная социальная политика»",
  "Базовая кафедра «ПСБ»",
  "Базовая кафедра Роспатента «Управление интеллектуальной собственностью»",
  "Базовая кафедра «Счетная палата Российской Федерации. Государственный аудит»",
  "Базовая кафедра «Технологии 1С»",
  "Базовая кафедра «Федеральная антимонопольная служба»",
  "Базовая кафедра «ФНС России»",
  "Кафедра английского языка и профессиональной коммуникации",
  "Кафедра аудита и корпоративной отчетности",
  "Кафедра банковского дела и монетарного регулирования",
  "Кафедра «Безопасность жизнедеятельности»",
  "Кафедра бизнес-аналитики",
  "Кафедра бизнес-информатики",
  "Кафедра «Государственное и муниципальное управление»",
  "Кафедра гуманитарных наук",
  "Кафедра иностранных языков и межкультурной коммуникации",
  "Кафедра информационной безопасности",
  "Кафедра информационных технологий",
  "Кафедра искусственного интеллекта",
  "Кафедра корпоративных финансов и корпоративного управления",
  "Кафедра логистики",
  "Кафедра маркетинга",
  "Кафедра массовых коммуникаций и медиабизнеса",
  "Кафедра математики и анализа данных",
  "Кафедра международного бизнеса",
  "Кафедра международного и публичного права",
  "Кафедра мировой экономики и мировых финансов",
  "Кафедра моделирования и системного анализа",
  "Кафедра налогов и налогового администрирования",
  "Кафедра общего и проектного менеджмента",
  "Кафедра общественных финансов",
  "Кафедра операционного и отраслевого менеджмента",
  "Кафедра отраслевых рынков",
  "Кафедра политологии",
  "Кафедра правового регулирования экономической деятельности",
  "Кафедра психологии и развития человеческого капитала",
  "Кафедра русского языка и литературы",
  "Кафедра социологии",
  "Кафедра стратегического и инновационного развития",
  "Кафедра страхования и экономики социальной сферы",
  "Кафедра туризма и гостиничного бизнеса",
  "Кафедра «Физическое воспитание»",
  "Кафедра финансового и инвестиционного менеджмента",
  "Кафедра «Финансовые технологии»",
  "Кафедра «Финансовый контроль и казначейское дело»",
  "Кафедра финансовых рынков и финансового инжиниринга",
  "Кафедра экономической безопасности и управления рисками",
  "Кафедра экономической теории",
  "Колледж информатики и программирования",
  "Лицей",
  "Московский финансовый колледж",
];
function employeeDetailsFields(values, currentDepartment = "") {
  const available = currentDepartment && !fuDepartments.includes(currentDepartment)
    ? [currentDepartment, ...fuDepartments] : fuDepartments;
  return `${field("full_name", "Фамилия, имя и отчество", { value: values.fullName })}
<div class="field"><label for="department">Кафедра или подразделение</label><select required name="department" id="department">${options(Object.fromEntries(available.map(name => [name, name])), "Выберите кафедру или подразделение", values.department)}</select>
<small><a href="https://www.fa.ru/university/structure/scientific-educational-departments/">Научно-образовательные подразделения</a> · <a href="https://www.fa.ru/university/structure/">Организационная структура</a></small></div>
<div class="date-fields">${field("passport_series", "Серия паспорта", { max: 4, pattern: "[0-9]{4}", inputMode: "numeric", value: values.passportSeries })}
${field("passport_number", "Номер паспорта", { max: 6, pattern: "[0-9]{6}", inputMode: "numeric", value: values.passportNumber })}</div>
${field("email", "Электронная почта", { type: "email", value: values.email })}
${field("phone", "Телефон", { type: "tel", value: values.phone })}
${field("education", "Образование", { value: values.education })}`;
}

function newEmployeePage(account, values = {}, message, status = 200) {
  return page("Новый сотрудник", `<a class="back" href="/staff/">К сотрудникам</a>
<div class="page-heading"><p class="kicker">Кабинет УКО</p><h1>Новый сотрудник</h1>
<p class="muted">Создайте карточку только после подтверждения кандидатуры. Система сформирует персональный чек-лист по доступной вам категории. Передайте сотруднику ссылку, логин и временный пароль; самостоятельной регистрации нет.</p></div>
<form action="/staff/new/" method="post" class="panel form-panel stack">${errorMessage(message)}
<input type="hidden" name="submission_id" value="${html(values.id ?? crypto.randomUUID())}">
${employeeDetailsFields(values)}
<div class="field"><label for="route_type">Категория и основание приёма</label><select required name="route_type" id="route_type">
${options(selectableCategories(account.category_labels ?? routes.labels), "Выберите категорию", values.routeType === "research" ? "faculty" : values.routeType)}</select></div>
${field("position_title", "Должность", { value: values.positionTitle })}
<div class="date-fields">
<div class="field"><label for="start_date">Дата выхода</label><input required type="date" name="start_date" id="start_date" value="${html(values.startDate)}"></div>
<div class="field"><label for="military-required">Военнообязанный</label>
<select required name="military_required" id="military-required">${options({ 1: "Да", 0: "Нет" }, "Выберите", values.militaryRequired)}</select></div>
</div>
<div class="field"><label for="competition">Конкурсная должность</label>
<select required name="competition" id="competition">${options({ 1: "Да, конкурс пройден", 0: "Нет" }, "Выберите основание", values.competition)}</select></div>
<div class="actions"><button class="button button-primary">Создать и выдать доступ</button>
<a class="button button-outline" href="/staff/">Отмена</a></div></form>`, { account, layout: "narrow", status });
}

function issuedPage(account, employee, password) {
  return page("Доступ выдан", `<div class="page-heading"><p class="kicker">Кабинет УКО</p>
<h1>Доступ выдан</h1><p class="muted">${html(employee.fullName)} · ${html(employee.department)}</p></div>
<section class="panel form-panel"><h2>Данные для входа</h2>
<p class="muted">Передайте сотруднику эту ссылку и данные для входа. Временный пароль показывается только на этой странице.</p>
<dl class="credentials">
<div><dt>Страница входа</dt><dd><a id="issued-url" href="/sign-in/">${html(employee.signInUrl)}</a></dd></div>
<div><dt>Логин</dt><dd><code id="issued-login">${html(employee.username)}</code></dd></div>
<div><dt>Временный пароль</dt><dd><code id="issued-password">${html(password)}</code></dd></div></dl>
<div class="actions"><button class="button button-primary" id="copy-credentials" type="button" hidden>Скопировать данные</button>
<a class="button button-outline" href="/staff/">К списку сотрудников</a></div><p class="copy-feedback" id="copy-feedback" role="status"></p></section>`, { account, layout: "narrow" });
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function digest(value) {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function passwordHash(password, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const saltBytes = Uint8Array.from(salt.match(/../g), byte => parseInt(byte, 16));
  const result = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" }, key, 256);
  return `${salt}:${hex(result)}`;
}

async function validPassword(password, hash) {
  const candidate = await passwordHash(password, hash.split(":")[0]);
  let difference = 0;
  for (let index = 0; index < hash.length; index += 1) {
    difference |= hash.charCodeAt(index) ^ candidate.charCodeAt(index);
  }
  return difference === 0;
}

function readToken(request) {
  const token = (request.headers.get("Cookie") ?? "").match(/(?:^|;\s*)__Host-pps-session=([a-f0-9]{64})(?:;|$)/);
  return token?.[1];
}

function setCookie(token, lifetime = sessionDuration) {
  return `${sessionCookie}=${token}; Path=/; Max-Age=${lifetime}; HttpOnly; Secure; SameSite=Lax`;
}

async function sessionFor(db, request) {
  const token = readToken(request);
  if (!token) return null;
  const row = await db.prepare(`SELECT a.*, s.token_hash, w.token_hash AS demo_hash, w.expires_at AS demo_expiry
    FROM sessions s JOIN accounts a ON a.id = s.account_id
    LEFT JOIN demo_workspaces w ON w.owner_id = COALESCE(a.issued_by, a.id)
    WHERE s.token_hash = ? AND s.expires_at > ? AND s.account_version = a.session_version`)
    .bind(await digest(token), Date.now()).first();
  if (row?.duty && !Object.hasOwn(allDuties, row.duty)) return null;
  const tokenForDemo = row?.demo_hash && row.demo_expiry > Date.now() ? demoToken(request) : null;
  if (tokenForDemo) row.demo_access = (await digest(tokenForDemo)) === row.demo_hash;
  return row;
}

async function startSession(db, account, previousHash) {
  const token = randomHex(32);
  const now = Date.now();
  const statements = [db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now)];
  if (previousHash) statements.push(db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(previousHash));
  statements.push(db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)")
    .bind(await digest(token), account.id, account.session_version, now + sessionDuration * 1000));
  await db.batch(statements);
  return setCookie(token);
}

function landing(account) {
  if (!account) return "/sign-in/";
  if (account.must_change) return "/employee/password/";
  if (account.duty) return account.duty === "admin" ? "/demo-admin/" : "/duties/";
  return account.role === "hr" ? "/staff/" : "/employee/checklist/";
}

async function readForm(request, maxSize = 4096) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0;
  let body = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return new URLSearchParams(body + decoder.decode());
    length += value.byteLength;
    if (length > maxSize) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

async function checkLoginRate(db, request) {
  const slot = Math.floor(Date.now() / 600000);
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const hash = await digest(`login:${address}`);
  const result = await db.prepare(`INSERT INTO login_attempts VALUES (?, ?, 1)
    ON CONFLICT(address_hash) DO UPDATE SET
      attempts = CASE WHEN time_slot = excluded.time_slot THEN min(attempts + 1, 21) ELSE 1 END,
      time_slot = excluded.time_slot
    RETURNING attempts`).bind(hash, slot).first();
  return result.attempts <= 20;
}

async function signIn(env, request, form) {
  const username = (form.get("username") ?? "").trim().toLowerCase();
  const password = form.get("password") ?? "";
  if (username.length > 64 || password.length > 128 || !username || !password) {
    return loginPage("Введите логин и пароль.", 400, "", {}, env.browserDemo);
  }
  if (await sessionFor(env.DB, request)) {
    return problem("Вы уже вошли", "Выйдите из кабинета перед входом под другой учётной записью.", 403);
  }
  if (env.browserDemo && username === browserDemoUko.username && password === browserDemoUko.password) {
    return startDemo(env, request, { entryRole: "hr" });
  }
  if (!(await checkLoginRate(env.DB, request))) {
    return loginPage("Слишком много попыток. Попробуйте через несколько минут.", 429, username, { "Retry-After": "600" }, env.browserDemo);
  }
  let account = await env.DB.prepare("SELECT * FROM accounts WHERE username = ?").bind(username).first();
  const configured = /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(env.HR_PASSWORD_HASH ?? "");
  const usable = /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(account?.password_hash ?? "");
  const hash = username === hrLogin ? (configured ? env.HR_PASSWORD_HASH : dummyHash) : usable ? account.password_hash : dummyHash;
  if (!(await validPassword(password, hash)) || (username === hrLogin ? !configured : !usable)
    || (account?.duty && !Object.hasOwn(allDuties, account.duty))) {
    return loginPage("Неверный логин или пароль.", 401, username, {}, env.browserDemo);
  }
  if (username === hrLogin && !account) {
    await env.DB.prepare(`INSERT INTO accounts (id, username, password_hash, role, created_at)
      VALUES (?, ?, ?, 'hr', ?) ON CONFLICT(username) DO NOTHING`)
      .bind(crypto.randomUUID(), hrLogin, hash, Date.now()).run();
    account = await env.DB.prepare("SELECT * FROM accounts WHERE username = ?").bind(username).first();
  }
  return redirect(landing(account), await startSession(env.DB, account));
}

function employeeDetailsValues(form) {
  return {
    fullName: formValue(form, "full_name"),
    department: formValue(form, "department"),
    passportSeries: formValue(form, "passport_series"),
    passportNumber: formValue(form, "passport_number"),
    email: formValue(form, "email"),
    phone: formValue(form, "phone"),
    education: formValue(form, "education"),
  };
}

function validEmployeeDetails(values, currentDepartment = "") {
  return Boolean(values.fullName && values.fullName.length <= 150
    && (fuDepartments.includes(values.department) || (currentDepartment && values.department === currentDepartment))
    && /^\d{4}$/.test(values.passportSeries) && /^\d{6}$/.test(values.passportNumber)
    && /^[^\s@]+@[^\s@]+$/.test(values.email) && values.email.length <= 150
    && values.phone && values.phone.length <= 150 && values.education && values.education.length <= 150);
}

async function issueEmployee(db, account, form, origin) {
  const values = {
    id: form.get("submission_id") ?? "",
    ...employeeDetailsValues(form),
    routeType: form.get("route_type") === "research" ? "faculty" : (form.get("route_type") ?? ""),
    militaryRequired: form.get("military_required") ?? "",
    positionTitle: formValue(form, "position_title"),
    competition: form.get("competition") ?? "",
    dueDate: "",
    startDate: form.get("start_date") ?? "",
  };
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(values.id)
    || !validEmployeeDetails(values) || !Object.hasOwn(routes.labels, values.routeType)
    || !["0", "1"].includes(values.militaryRequired) || !["0", "1"].includes(values.competition)
    || !values.positionTitle || values.positionTitle.length > 150 || !validDay(values.startDate)) {
    return newEmployeePage(account, values, "Проверьте поля и выберите параметры маршрута.", 400);
  }
  if (await db.prepare("SELECT id FROM accounts WHERE id = ?").bind(values.id).first()) return redirect("/staff/");

  const username = `fu-${values.id.replaceAll("-", "")}`;
  const password = randomHex(12);
  const tasks = [...routes.tasks[values.routeType], localRulesTask];
  values.dueDate = shiftDay(values.startDate, 5);
  const spec = await savedSpec(db, account.id, values.routeType);
  const statements = [
    db.prepare(`INSERT INTO accounts
      (id, username, password_hash, role, must_change, full_name, department, route_type, issued_by, created_at, due_date, document_spec, start_date, military_required, position_title, competition)
      VALUES (?, ?, ?, 'employee', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(values.id, username, await passwordHash(password), values.fullName, values.department, values.routeType, account.id, Date.now(), values.dueDate, JSON.stringify(spec), values.startDate, Number(values.militaryRequired), values.positionTitle, Number(values.competition)),
    db.prepare("INSERT INTO onboarding_details(employee_id,passport_series,passport_number,email,phone,education) VALUES (?,?,?,?,?,?)").bind(values.id,values.passportSeries,values.passportNumber,values.email,values.phone,values.education),
    ...tasks.map(task => db.prepare("INSERT INTO onboarding_tasks (employee_id, position, title, description, status, resources) VALUES (?, ?, ?, ?, ?, ?)").bind(
      values.id, task.position, task.title, task.description,
      task.code === "military" && values.militaryRequired === "0" ? "skipped" : task.status,
      JSON.stringify(task.resources),
    )),
  ];
  try {
    await db.batch(statements);
  } catch (error) {
    if (await db.prepare("SELECT id FROM accounts WHERE id = ?").bind(values.id).first()) return redirect("/staff/");
    throw error;
  }
  return issuedPage(account, { ...values, username, signInUrl: new URL("/sign-in/", origin).href }, password);
}

async function changePassword(db, account, form) {
  const temporary = form.get("old_password") ?? "";
  const password = form.get("new_password") ?? "";
  if (password.length < 12 || password.length > 128 || password !== form.get("confirmation") ||
    password === temporary || /^\d+$/.test(password)) {
    return passwordPage(account, "Введите новый пароль длиной от 12 до 128 символов и повторите его. Он должен отличаться от временного и содержать не только цифры.", 400);
  }
  if (!temporary || temporary.length > 128 || !(await validPassword(temporary, account.password_hash))) {
    return passwordPage(account, "Проверьте временный пароль.", 400);
  }
  const result = await db.prepare(`UPDATE accounts SET password_hash = ?, must_change = 0, session_version = session_version + 1
    WHERE id = ? AND must_change = 1 AND session_version = ?`)
    .bind(await passwordHash(password), account.id, account.session_version).run();
  if (result.meta.changes !== 1) return redirect("/sign-in/", setCookie("", 0));
  const updated = { ...account, must_change: 0, session_version: account.session_version + 1 };
  return redirect(landing(updated), await startSession(db, updated, account.token_hash));
}


async function detailsFor(db, id) {
  return await db.prepare("SELECT * FROM onboarding_details WHERE employee_id=?").bind(id).first() ?? {};
}

const moscowPassLocations = {
  "Корпуса и подразделения": [
    "Ленинградский проспект, 49/2",
    "Ленинградский проспект, 51, корп. 1",
    "Ленинградский проспект, 51, стр. 4",
    "Ленинградский проспект, 53",
    "Ленинградский проспект, 55",
    "4-й Вешняковский проезд, 4",
    "Малый Златоустинский переулок, 7, стр. 1",
    "Настасьинский переулок, 3, стр. 1",
    "проспект Мира, 101, стр. 1",
    "проспект Мира, 101, стр. 2",
    "Кронштадтский бульвар, 37Б",
    "ул. Верхняя Масловка, 15",
    "ул. Верхняя Масловка, 15, стр. 1",
    "ул. Касаткина, 15, стр. 1",
    "ул. Касаткина, 17, стр. 1",
    "ул. Кибальчича, 1, стр. 1",
    "ул. Кибальчича, 1, стр. 2",
    "ул. Кусковская, 45",
    "ул. Михалковская, 36, стр. 1",
    "ул. Олеко Дундича, 23",
    "ул. Щербаковская, 38",
  ],
  "Спортивные объекты": ["ул. Большая Филёвская, 20"],
  "Общежития": [
    "Ленинградский проспект, 51, корп. 2",
    "Ленинградский проспект, 51, корп. 3",
    "Коломенский проезд, 17",
    "ул. Балтийская, 10, корп. 2",
    "ул. Балтийская, 10, корп. 3",
    "ул. Бориса Галушкина, 11",
    "ул. Бутырская, 79",
    "ул. Керченская, 1А, корп. 2",
    "ул. Керченская, 1А, корп. 3",
    "ул. Новопесчаная, 15А",
  ],
};
const moscowPassAddressSet = new Set(Object.values(moscowPassLocations).flat());

function passLocationField(current = "") {
  const option = address => `<option value="${html(address)}"${address === current ? " selected" : ""}>${html(address)}</option>`;
  return `<div class="field"><label for="location">Корпус или адрес в Москве</label>
<select id="location" name="location" required>
<option value="">Выберите адрес</option>
${Object.entries(moscowPassLocations).map(([group, addresses]) =>
    `<optgroup label="${html(group)}">${addresses.map(option).join("")}</optgroup>`).join("")}
${current && !moscowPassAddressSet.has(current) ? `<optgroup label="Адрес из заявки">${option(current)}</optgroup>` : ""}
</select></div>`;
}

const passStages = [
  ["requested", "Заявка отправлена"],
  ["collected", "УКО забрало данные"],
  ["issued", "Пропуск заказан"],
  ["ready", "Пропуск готов к получению"],
  ["received", "Пропуск получен"],
];

function passStatus(state) {
  const stage = passStages.find(([code]) => code === state);
  return `<span class="status status-${["ready", "received"].includes(state) ? "done" : "waiting"}">${stage?.[1] ?? "Заявка не подана"}</span>`;
}

function passProfile(employee, details) {
  return {
    "ФИО": employee.full_name, "Кафедра или подразделение": employee.department,
    "Телефон": details.phone, "Почта": details.email,
    "Серия паспорта": details.passport_series, "Номер паспорта": details.passport_number,
    "Образование": details.education,
  };
}

async function extraCabinet(request, env, url) {
  const match = /^\/pass-request\/(?:([0-9a-f-]{36})\/)?$/.exec(url.pathname);
  if (!match) return null;
  const db = env.DB;
  const account = await sessionFor(db, request);
  if (!account) return redirect("/sign-in/");
  if (account.must_change) return redirect("/employee/password/");
  const hr = staffOnly(account);
  if (!hr && account.role !== "employee") return problem("Нет доступа", "Раздел доступен сотруднику и УКО.", 403, account);
  const employee = hr && match[1] ? await employeeFor(db, account, match[1]) : !hr && !match[1] ? account : null;
  if (!employee) return problem("Заявка недоступна", "Откройте раздел из своего кабинета.", 404, account);

  const staffPass = `/pass-request/${employee.id}/`;
  const path = hr ? staffPass : "/pass-request/";
  const details = await detailsFor(db, employee.id);
  const order = await db.prepare("SELECT * FROM pass_orders WHERE employee_id=?").bind(employee.id).first();
  const state = details.pass_state ?? "none";
  const collected = order?.profile ? JSON.parse(order.profile) : null;
  const profile = collected ?? passProfile(employee, details);
  const next = hr ? { requested: "collected", collected: "issued", issued: "ready" }[state]
    : { none: "requested", ready: "received" }[state];
  const labels = {
    requested: "Отправить заявку в УКО", collected: "Отметить «Данные забраны»",
    issued: "Зарегистрировать заказ пропуска", ready: "Отметить готовность пропуска",
    received: "Подтвердить получение",
  };
  if (request.method === "POST") {
    if (request.headers.get("Origin") !== url.origin) return problem("Запрос отклонён", "Повторите действие.", 403, account);
    const form = await readForm(request);
    if (!next || form?.get("state") !== next) return problem("Действие недоступно", "Статус заявки уже изменился или предыдущий этап не завершён.", 409, account);

    const visitDate = formValue(form, "visit_date");
    const location = formValue(form, "location");
    const pickup = formValue(form, "pickup");
    if (["requested", "issued"].includes(next)) {
      const knownAddress = moscowPassAddressSet.has(location) || (next === "issued" && location && location === order?.location);
      if (!validDay(visitDate) || visitDate < moscowDay() || !knownAddress) {
        return problem("Проверьте данные визита", "Укажите дату визита и выберите адрес из списка.", 400, account);
      }
    }
    if (next === "ready" && (!pickup || pickup.length > 150)) {
      return problem("Укажите место получения", "Напишите, где сотрудник сможет получить разовый пропуск.", 400, account);
    }

    const update = next === "requested"
      ? db.prepare(`INSERT INTO onboarding_details(employee_id,pass_state) VALUES (?,'requested')
        ON CONFLICT(employee_id) DO UPDATE SET pass_state='requested' WHERE pass_state='none'`).bind(employee.id)
      : db.prepare("UPDATE onboarding_details SET pass_state=? WHERE employee_id=? AND pass_state=?").bind(next, employee.id, state);
    const recipient = hr ? employee.id : employee.issued_by;
    const label = hr ? passStages.find(([code]) => code === next)[1] + " · Разовый пропуск"
      : next === "received" ? `Получение пропуска подтверждено · ${employee.full_name}` : `Заявка на разовый пропуск · ${employee.full_name}`;
    const now = Date.now();
    const [result] = await db.batch([
      update,
      db.prepare(`INSERT INTO pass_orders(employee_id, visit_date, location, profile, collection_at, order_ref, pickup, updated_at)
        SELECT ?,?,?,?,?,?,?,? WHERE changes()=1
        ON CONFLICT(employee_id) DO UPDATE SET
          visit_date=COALESCE(excluded.visit_date, pass_orders.visit_date),
          location=COALESCE(excluded.location, pass_orders.location),
          profile=COALESCE(excluded.profile, pass_orders.profile),
          collection_at=COALESCE(excluded.collection_at, pass_orders.collection_at),
          order_ref=COALESCE(excluded.order_ref, pass_orders.order_ref),
          pickup=COALESCE(excluded.pickup, pass_orders.pickup), updated_at=excluded.updated_at`)
        .bind(employee.id, ["requested", "issued"].includes(next) ? visitDate : null,
          ["requested", "issued"].includes(next) ? location : null, next === "collected" ? JSON.stringify(profile) : null,
          next === "collected" ? now : null, next === "issued" ? "РП-" + crypto.randomUUID().slice(0, 8).toUpperCase() : null,
          next === "ready" ? pickup : null, now),
      db.prepare(`INSERT INTO engagement_notices(account_id,title,href,created_at)
        SELECT ?,?,?,? WHERE changes()=1`).bind(recipient, label, hr ? "/pass-request/" : staffPass, now),
    ]);
    if (!result.meta.changes) return problem("Статус уже изменился", "Откройте актуальное состояние заявки.", 409, account);
    return redirect(path);
  }
  if (request.method !== "GET") return problem("Действие недоступно", "Откройте заявку из кабинета.", 405, account);

  const step = passStages.findIndex(([code]) => code === state);
  const visitFields = ["requested", "issued"].includes(next) ? `<div class="date-fields">
<div class="field"><label for="visit_date">Дата визита</label><input id="visit_date" name="visit_date" type="date" min="${moscowDay()}" value="${html(order?.visit_date ?? "")}" required></div>
${passLocationField(order?.location)}</div>
<small><a href="https://www.fa.ru/upload/iblock/4a8/n6e9jy6fhlkdk4h13a1l5eiydw9zk4as.pdf">Адреса в лицензии</a> ·
<a href="https://www.fa.ru/university/dormitories/">Адреса общежитий</a></small>` : "";
  const form = next ? buttonForm(path, labels[next], undefined, `<input type="hidden" name="state" value="${next}">
${visitFields}${next === "ready" ? field("pickup", "Где получить пропуск", { value: order?.location ?? "" }) : ""}`) : "";
  const visit = [
    ...(order?.visit_date ? [["Дата визита", businessDay(order.visit_date)], ["Корпус или адрес", order.location]] : []),
    ...(order?.order_ref ? [["Номер заказа", order.order_ref]] : []),
    ...(order?.pickup ? [["Место получения", order.pickup]] : []),
  ];
  const renderFields = fields => `<dl class="pass-data">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${html(value || "Не указано")}</dd></div>`).join("")}</dl>`;
  const formHeading = {
    requested: "Укажите данные визита", collected: "Сверьте данные сотрудника",
    issued: "Зарегистрируйте заказ", ready: "Укажите место выдачи", received: "Подтвердите получение",
  };
  return page("Разовый пропуск", `<a class="back" href="${hr ? `/staff/route/${employee.id}/` : "/employee/checklist/"}">${hr ? "К карточке сотрудника" : "К чек-листу"}</a>
<header class="workspace-heading"><div><h1>Разовый пропуск</h1><p class="muted">${html(employee.full_name)}</p></div>${passStatus(state)}</header>
<div class="pass-layout"><div class="stack">
${next && next !== "collected" ? `<section class="panel pass-panel stack"><h2>${formHeading[next]}</h2>${form}</section>` : ""}
${hr && state !== "none" ? `<section class="panel pass-panel stack"><h2>${next === "collected" ? formHeading[next] : collected ? "Данные, забранные УКО" : "Данные сотрудника"}</h2>
${order?.collection_at ? `<p class="muted">Забраны ${html(promptDate(order.collection_at))}</p>` : ""}
${renderFields(Object.entries(profile))}${next === "collected" ? form : ""}</section>` : ""}
${visit.length ? `<section class="panel pass-panel stack"><h2>Сведения о визите</h2>${renderFields(visit)}</section>` : ""}
${!next && !hr ? `<section class="panel pass-panel"><h2>${state === "received" ? "Заявка завершена" : "Заявка в УКО"}</h2>
<p class="muted">${state === "received" ? "Получение пропуска подтверждено." : "Когда пропуск будет готов, здесь появится место получения."}</p></section>` : ""}
</div><aside class="panel pass-panel pass-timeline" aria-label="Ход заявки"><h2>Ход заявки</h2><ol class="pass-steps">
${passStages.map(([, label], index) => {
    const current = index === step;
    const complete = index < step || state === "received";
    return `<li${current ? ' aria-current="step"' : ""}${complete ? " data-done" : ""}>
<span class="pass-step-marker" aria-hidden="true">${complete ? "✓" : index + 1}</span>
<span>${label}<span class="sr-only"> · ${current ? "Текущий статус" : complete ? "Выполнено" : "Ожидается"}</span></span></li>`;
  }).join("")}</ol></aside></div>`, { account });
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "GET") {
    const scripts = {
      "/static/intake/app.css": [css, "text/css; charset=utf-8"],
      "/static/intake/app.js": [copyScript, "text/javascript; charset=utf-8"],
      "/django-worker.js": ["self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',event=>event.waitUntil(self.registration.unregister()));", "text/javascript; charset=utf-8"],
    };
    if (Object.hasOwn(scripts, path)) {
      const [contents, type] = scripts[path];
      return new Response(contents, { headers: { "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } });
    }
    if (env.browserDemo && (path === "/staff/" || path.startsWith("/staff/route/") || path.startsWith("/workflow/"))) {
      await seedBelovaCompletion(env.DB, await currentDemo(env, request));
    }
  }

  const extra = await extraCabinet(request, env, url); if (extra) return extra;
  const demonstration = await demoHandle(request, env, url);
  if (demonstration) return demonstration;
  const portal = await engagementHandle(request, env, url);
  if (portal) return portal;
  const workflow = await workflowHandle(request, env, url);
  if (workflow) return workflow;

  const allowed = {
    "/": "GET", "/login/": "GET", "/sign-in/": "GET POST", "/sign-out/": "POST",
    "/staff/": "GET", "/staff/new/": "GET POST",
    "/employee/checklist/": "GET", "/employee/progress/": "GET", "/employee/archive/": "POST", "/employee/welcome/": "GET", "/employee/password/": "GET POST",
  };
  if (!Object.hasOwn(allowed, path)) return problem("Страница не найдена", "Откройте страницу входа, чтобы продолжить.", 404);
  if (!allowed[path].split(" ").includes(request.method)) {
    return problem("Действие недоступно", "Этот адрес используется для другого действия.", 405, null, { Allow: allowed[path].split(" ").join(", ") });
  }

  let form;
  if (request.method === "POST") {
    if (request.headers.get("Origin") !== url.origin) {
      return problem("Запрос отклонён", "Откройте страницу приложения и повторите действие.", 403);
    }
    if (path !== "/sign-out/") {
      form = await readForm(request);
      if (!form) return problem("Запрос отклонён", "Не удалось прочитать данные формы.", 400);
    }
  }
  if (path === "/login/") return redirect("/sign-in/");
  if (path === "/sign-in/" && form) return signIn(env, request, form);
  const account = await sessionFor(env.DB, request);
  if (path === "/") return redirect(account ? landing(account) : "/sign-in/");
  if (path === "/sign-in/") return account ? redirect(landing(account)) : loginPage("", 200, "", {}, env.browserDemo);
  if (path === "/sign-out/") {
    if (account) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(account.token_hash).run();
    return redirect("/sign-in/", setCookie("", 0));
  }
  if (!account) return redirect("/sign-in/");

  if (path === "/employee/password/") {
    if (!account.must_change) return redirect(landing(account));
    return form ? changePassword(env.DB, account, form) : passwordPage(account);
  }
  const appropriate = path.startsWith("/staff/") ? staffOnly(account) : account.role === "employee";
  if (!appropriate) return problem("Нет доступа", "Эта страница недоступна для вашей роли.", 403, account);
  if (account.must_change) return redirect("/employee/password/");
  if (path === "/employee/archive/") return archiveEmployeeRoute(env.DB, account, account, "/employee/checklist/");
  if (path === "/staff/") {
    const query = url.searchParams;
    const choice = (name, allowed, fallback = "") => allowed.includes(query.get(name)) ? query.get(name) : fallback;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    const filters = {
      q: (query.get("q") ?? "").trim().slice(0, 120),
      category: choice("category", Object.keys(routes.labels)).replace(/^research$/, "faculty"),
      sort: choice("sort", ["date", "deadline", "progress"], "date"),
      order: choice("order", ["asc", "desc"], "desc"),
      view: choice("view", ["active", "overdue", "archive"], "active"),
      attention: choice("attention", ["all", "overdue", "review", "passes", "idle"], "all"),
      stats: query.get("stats") === "1" ? "1" : "",
      period: validDay(from) || validDay(to) ? "custom" : choice("period", ["7", "14", "30", "custom"], "7"),
      from: validDay(from) ? from : "",
      to: validDay(to) ? to : "",
    };
    const { results } = await env.DB.prepare(`SELECT a.id, a.full_name, a.department, a.route_type, a.sex, a.military_required, a.start_date, a.position_title,
      a.must_change, a.created_at, a.due_date, a.archived_at, t.status AS package_status, d.pass_state,
      ${taskStatesSql} AS task_states,
      (SELECT MAX(occurred_at) FROM workflow_events
        WHERE employee_id=a.id AND (to_status='done' OR (action='military_skipped' AND a.military_required=0))) AS completed_at
      FROM accounts a JOIN onboarding_tasks t ON t.employee_id=a.id AND t.position=1
      LEFT JOIN onboarding_details d ON d.employee_id=a.id
      WHERE a.issued_by=? AND a.role='employee'`).bind(account.id).all();
    const [labels, activity] = await Promise.all([categoryLabels(env.DB, account.id), staffRecentActivity(env.DB, account.id)]);
    return staffPage({ ...account, category_labels: labels }, results, filters, activity, query.get("archived"));
  }
  if (path === "/staff/new/") {
    const staffAccount = { ...account, category_labels: await categoryLabels(env.DB, account.id) };
    return form ? issueEmployee(env.DB, staffAccount, form, url.origin) : newEmployeePage(staffAccount);
  }
  if (path === "/employee/progress/") return redirect("/employee/checklist/");
  const [{ results }, locations] = await Promise.all([
    employeeTaskQuery(env.DB, account.id).all(),
    directoryFor(env.DB, account.issued_by),
  ]);
  if (path === "/employee/welcome/") return redirect("/employee/checklist/");
  const details = await detailsFor(env.DB, account.id);
  return checklistPage({ ...account, category_labels: await categoryLabels(env.DB, account.issued_by) }, results.map(task =>
    visibleMilitaryTask(account, task.position === 8 ? { ...task, contract_ready: details.contract_ready } : task)), locations);
}

const worker = {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("Onboarding request failed", error.message);
      return problem("Сервис временно недоступен", "Обновите страницу через несколько секунд.", 503);
    }
  },
};

const maxFileSize = 5 * 1024 * 1024;
const staffDuties = {
  military: ["Воинский учёт", 2],
  medical: ["Медорганизация", 3],
  safety: ["Охрана труда", 4],
  fire: ["Пожарная безопасность", 5],
  info: ["Информационная безопасность", 6],
  civil: ["Гражданская оборона", 7],
};
const demoRecordedDuties = new Set(["medical", "military"]);
const instructorDuties = new Set(["safety", "fire", "info", "civil"]);
const instructorStages = new Set([...instructorDuties].map(duty => staffDuties[duty][1]));
const ukoTaskDescriptions = {
  10: "Кадровик УКО подтверждает готовность рабочей учётной записи.",
  11: "Кадровик УКО отмечает готовность кампусной карты.",
  12: "Кадровик УКО отмечает оформление получения заработной платы.",
};
const employeeReports = {
  11: { yes: "Карта получена", no: "Карта не получена", button: "Карту получил",
    instruction: "Когда получите кампусную карту, отметьте получение в этом этапе." },
  12: { yes: "Заявление подано", no: "Заявление не подано", button: "Отметить подачу заявления",
    instruction: "После подачи заявления на оформление получения заработной платы отметьте это в данном этапе." },
};
const taskDescription = task => employeeReports[task.position]?.instruction ?? ukoTaskDescriptions[task.position] ?? task.description;
const demoRecordedPositions = [...demoRecordedDuties].map(role => staffDuties[role][1]);
const owners = Object.fromEntries(Object.values(staffDuties).map(([label, position]) => [position, label]));
const ukoContact = "+7 (499) 943-93-52 (УКО)";
const defaultDirectory = {
  1: { contact: ukoContact, instructions: "Часы, адрес и кабинет указываются при подтверждении визита." },
  2: { instructions: "Для работников — пост № 1 военно-учётного стола Финуниверситета (Второй отдел)." },
  3: {
    address: "Москва, ул. Зюзинская, 3",
    hours: "Понедельник — пятница, 10:00–17:30",
    contact: "+7 926 546-08-75 · ООО «ЛЕКАРЬ-2006», клиника «Индивита»",
    instructions: "Уточните порядок приёма в клинике и пройдите предварительный медосмотр.",
  },
  4: { address: "Москва, Ленинградский проспект, д. 49/2, кабинет 1", hours: "Пн–чт 10:00–11:30 и 13:00–17:30, пт 10:00–11:30 и 13:00–16:15" },
  5: { address: "Москва, Ленинградский проспект, д. 49/2, кабинет 136", hours: "Пн–пт 10:00–12:00 и 15:00–16:00", contact: ukoContact },
  6: { address: "Москва, Ленинградский проспект, д. 49/2, кабинет 3, 1-й этаж", hours: "Пн–чт 10:00–11:00 и 15:00–17:00, пт 10:00–11:00 и 15:00–16:00" },
  7: { contact: ukoContact, instructions: "Адрес, кабинет и часы сообщает УКО при выдаче контрольного листа." },
  8: { contact: ukoContact, instructions: "Место и время оформления уточняются при записи в УКО." },
  9: { contact: ukoContact, instructions: "Место и время оформления уточняются при записи в УКО." },
};
const statuses = routes.statuses;
const canEdit = status => ["ready", "returned"].includes(status);
const finalStatus = status => ["done", "skipped"].includes(status);
const hasUploads = position => [1, 2, 8, 9].includes(position);
const binaryProcedure = position => position === 3 || instructorStages.has(position);
const taskStatusLabel = task => binaryProcedure(task.position)
  ? (task.status === "done" ? "Пройдено" : "Не пройдено")
  : statuses[task.status];
const staffOnly = user => user.role === "hr" && !user.duty;
const canConfirmTask = (user, position) => user.duty
  ? staffDuties[user.duty]?.[1] === position
  : staffOnly(user) && ([3, 8, 9].includes(position) || Object.hasOwn(ukoTaskDescriptions, position)
    || (user.demo_access && demoRecordedPositions.includes(position)));
const canConfigure = user => staffOnly(user) || user.duty === "admin";
const settingsOwner = user => user.duty ? user.issued_by : user.id;
const allDuties = { ...staffDuties, admin: ["Администратор справочников", 0] };
const ownerLabel = position => owners[position] ?? "Управление кадрового обеспечения";
const officialInstructions = "https://www.fa.ru/employee/applying/npr/";
const officialOnboardingGuide = "https://www.fa.ru/employee/applying/guide/";
const officialMilitaryGuide = "https://www.fa.ru/university/structure/university/2otdel/new-employees/";
const guideSteps = new Set([4, 5, 6, 7, 11]);

function defaultSpec(category, legacy = false) {
  const links = routes.tasks[category][0].resources;
  const academic = ["faculty", "research", "teacher"].includes(category);
  return [
    { label: academic ? links[0].label : "Заявление о приёме на работу", url: academic ? links[0].url : officialInstructions, required: true },
    ...(legacy ? [{ label: "Ранее загруженный комплект документов", url: officialInstructions, required: true }] : [
      { label: "Паспорт", required: true },
      { label: "Документ об образовании или квалификации", required: academic },
      { label: "Трудовая книжка или сведения о трудовой деятельности", required: false },
      { label: "СНИЛС или уведомление о регистрации", required: false },
    ]),
    ...links.slice(academic ? 1 : 0, -1).map(resource => ({ ...resource, required: !resource.label.includes("если требуется") })),
  ];
}

function documentSpec(employee, position) {
  if (position !== 1) return hasUploads(position) ? [{ label: "Подтверждающий файл", required: false }] : [];
  const academic = ["faculty", "research", "teacher"].includes(employee.route_type);
  const items = employee.document_spec ? JSON.parse(employee.document_spec) : defaultSpec(employee.route_type, Boolean(employee.legacy_documents));
  const criminalUrl = "https://www.fa.ru/employee/applying/criminal/";
  const criminalIndex = items.findIndex(item => item.label.toLowerCase().includes("судимости") || item.url === criminalUrl);
  const psychIndex = items.findIndex(item => /психиатрическ/i.test(item.label));
  if (criminalIndex === -1) {
    items.push({ label: "Справка об отсутствии (наличии) судимости", url: criminalUrl, required: academic });
  } else {
    items[criminalIndex] = { ...items[criminalIndex], url: criminalUrl, required: academic || items[criminalIndex].required };
  }
  if (psychIndex === -1) {
    items.push({ label: "Подтверждение психиатрического освидетельствования", required: Boolean(employee.psych_required) });
  } else if (employee.psych_required) {
    items[psychIndex] = { ...items[psychIndex], required: true };
  }
  return items;
}

function validDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

function promptDate(ms) {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow" }).format(ms);
}

async function directoryFor(db, owner) {
  const { results } = await db.prepare("SELECT position, address, hours, contact, instructions FROM directory WHERE owner_id = ?")
    .bind(owner).all();
  return { ...defaultDirectory, ...Object.fromEntries(results.map(item => [item.position, item])) };
}

function locationInfo(position, location) {
  return `<div class="location-info"><strong>${html(ownerLabel(position))}</strong>
${location?.address ? `<p>${html(location.address)}</p>` : ""}
${location?.hours ? `<p>${html(location.hours)}</p>` : ""}
${location?.contact ? `<p>${html(location.contact)}</p>` : ""}
${location?.instructions ? `<p>${html(location.instructions)}</p>` : ""}
${position === 2 ? `<p><a href="${officialMilitaryGuide}">Порядок воинского учёта для новых сотрудников на сайте Финуниверситета</a></p>`
  : guideSteps.has(position) || !location?.address ? `<p class="muted"><a href="${guideSteps.has(position) ? officialOnboardingGuide : officialInstructions}">Адреса и контакты на сайте университета</a></p>` : ""}</div>`;
}

const taskClockSql = `COALESCE(
  (SELECT MAX(e.occurred_at) FROM workflow_events e
   WHERE e.employee_id = onboarding_tasks.employee_id AND e.position = onboarding_tasks.position
     AND (e.to_status IN ('ready', 'returned') OR e.action IN ('contract_ready', 'card_ready'))),
  CASE WHEN onboarding_tasks.position=14 THEN
    (SELECT MAX(e.occurred_at) FROM workflow_events e WHERE e.employee_id=onboarding_tasks.employee_id
      AND e.position IN (1,3) AND e.to_status='done')
  END)`;
const taskStatesSql = `(SELECT group_concat(position || ':' || status || ':' || COALESCE(d.contract_ready,0)
    || ':' || COALESCE(card_ready,0) || ':' || COALESCE(employee_reported,0) || ':' || COALESCE(${taskClockSql},0))
  FROM onboarding_tasks WHERE employee_id=a.id)`;

function parseTaskStates(value) {
  return (value ?? "").split(",").filter(Boolean).map(entry => {
    const [position, status, contractReady, cardReady, reported, startedAt] = entry.split(":");
    return { position: Number(position), status, contract_ready: Number(contractReady),
      contract_ready: "Трудовой договор готов",
  card_ready: Number(cardReady), employee_reported: Number(reported), clock_started_at: Number(startedAt) };
  });
}

async function taskFor(db, id, position) {
  return db.prepare(`SELECT *, ${taskClockSql} AS clock_started_at FROM onboarding_tasks WHERE employee_id = ? AND position = ?`)
    .bind(id, position).first();
}

async function employeeFor(db, user, id) {
  if (user.role === "employee") return user.id === id ? user : null;
  const supervisor = user.duty ? user.issued_by : user.id;
  return db.prepare("SELECT * FROM accounts WHERE id = ? AND role = 'employee' AND issued_by = ?").bind(id, supervisor).first();
}

function taskAllowed(user, position) {
  return !user.duty || staffDuties[user.duty]?.[1] === position;
}

function taskUrl(employee, position) {
  return `/workflow/${employee.id}/${position}/`;
}

async function filesFor(db, employeeId, position) {
  const { results } = await db.prepare(`SELECT * FROM file_versions WHERE employee_id = ? AND position = ?
    ORDER BY id DESC`).bind(employeeId, position).all();
  return results;
}

async function eventsFor(db, employeeId, position, excludedPositions = []) {
  const query = `SELECT e.*, a.full_name, a.role, a.duty, t.title
      FROM workflow_events e JOIN accounts a ON a.id = e.actor_id
      JOIN onboarding_tasks t ON t.employee_id = e.employee_id AND t.position = e.position
      WHERE e.employee_id = ?`;
  const excluded = excludedPositions.length ? ` AND e.position NOT IN (${excludedPositions.map(() => "?").join(",")})` : "";
  const statement = position ? db.prepare(query + " AND e.position = ? ORDER BY e.id DESC LIMIT 100").bind(employeeId, position)
    : db.prepare(query + excluded + " ORDER BY e.id DESC LIMIT 200").bind(employeeId, ...excludedPositions);
  return (await statement.all()).results;
}

const actions = {
  employee_report: "Обновлён статус от сотрудника", card_ready: "Карта готова к выдаче",
  submit: "Отправлено на проверку", return: "Возвращено", approve: "Согласовано",
  ready: "Этап открыт", reopen: "Отмечено как непройденное", waiting: "Этап ждёт выполнения обязательной процедуры", military_required: "Воинский учёт требуется", military_skipped: "Воинский учёт не требуется", done: "Выполнено", export: "Сформирована выгрузка для 1С",
};

function eventList(events, includeTask = false) {
  return `<ul class="events">${events.map(event => `<li><strong>${html(actions[event.action])}${includeTask ? ` · ${html(event.title)}` : ""}</strong>
<small>${html(promptDate(event.occurred_at))} · ${html(event.full_name || "УКО")}</small>
${event.from_status && event.to_status ? `<small>Статус изменён с «${html(statuses[event.from_status])}» на «${html(statuses[event.to_status])}»</small>` : ""}
${event.note ? `<p class="message-text">${html(event.note)}</p>` : ""}</li>`).join("")}</ul>`;
}

function buttonForm(url, label, revision, additional = "", secondary = false) {
  return `<form action="${html(url)}" method="post" class="stack">
${revision === undefined ? "" : `<input type="hidden" name="revision" value="${revision}">`}
${additional}<div><button class="button button-${secondary ? "outline" : "primary"}">${html(label)}</button></div></form>`;
}

function textarea(name, label, value = "", limit = 1500) {
  return `<div class="field"><label for="${name}">${label}</label><textarea rows="3" maxlength="${limit}" name="${name}" id="${name}">${html(value)}</textarea></div>`;
}

function taskLinks(task) {
  const occupationalAndFire = {
    label: "Контрольный лист инструктажей по охране труда и пожарной безопасности",
    url: "https://www.fa.ru/upload/constructor/15d/cshak4f7vlurf0y9h5bpldb0uy9evh9h/Kontrolnyy-list-instruktazhey-po-okhrane-truda-i-pozharnoy-bezopasnosti.pdf",
  };
  const links = JSON.parse(task.resources);
  if ([4, 5].includes(task.position)) links.push(occupationalAndFire);
  if (task.position === 6) links.push({
    label: "Контрольный лист инструктажа по информационной безопасности",
    url: "https://www.fa.ru/upload/constructor/e0e/8nl37ht09bg9hugtkro90o85wzvdmoze/Blank-kontrolnyy-list-instruktazha-po-informatsionnoy-bezopasnosti.pdf",
  });
  return links.length ? `<ul class="resource-list">${links.map(link =>
    `<li><a href="${html(link.url)}">${html(link.label)}</a></li>`).join("")}</ul>` : "";
}

function campusCardReady(task) {
  return Boolean(task && (task.card_ready || task.employee_reported === 1 || task.status === "done"));
}

function employeeReportStatus(task) {
  const report = employeeReports[task.position];
  if (!report) return "";
  const { employee_reported: recorded, status } = task;
  if (task.position === 11 && status !== "done" && recorded !== 1) {
    return campusCardReady(task) ? '<span class="status status-done">Готова — заберите</span>'
      : '<span class="status status-waiting">Не готова</span>';
  }
  const label = recorded === 1 ? report.yes : status === "done" && recorded == null ? "Отметки сотрудника нет" : report.no;
  return `<span class="status status-${recorded === 1 ? "done" : "waiting"}">${label}</span>`;
}

function specialTaskControls(user, employee, task, routeTasks) {
  const details = employee.details ?? {};
  const employeeRole = user.role === "employee";
  const url = taskUrl(employee, task.position);
  const section = content => `<section class="panel form-panel stack">${content}</section>`;
  if (task.position === 14) {
    return employeeRole && task.status === "ready" ? section(buttonForm(url + "complete/", "Подтвердить ознакомление", task.revision,
      `<div class="field"><label for="local-rules-date">Дата ознакомления</label><input id="local-rules-date" name="completed_on" type="date" max="${moscowDay()}" value="${moscowDay()}" required></div>`)) : "";
  }
  if (task.position === 8) {
    const ready = details.contract_ready || task.status === "done";
    const acknowledged = task.status === "done";
    return section(`<h2>Подписание трудового договора</h2>
<p class="status ${ready ? "status-done" : "late"}">${ready ? "Трудовой договор готов" : "В процессе подготовки"}</p>
${staffOnly(user) && task.status === "ready" && !ready ? buttonForm(url + "contract-ready/", "Трудовой договор готов", task.revision) : ""}
${ready ? `<p class="status ${acknowledged ? "status-done" : "late"}">${acknowledged ? "Ознакомился с ТД" : "Не ознакомился с ТД"}</p>` : ""}
${employeeRole && ready && task.status === "ready" ? buttonForm(url + "complete/", "Ознакомился с ТД", task.revision) : ""}`);
  }
  if (task.position === 9) {
    const acknowledged = task.status === "done";
    const canAcknowledge = employeeRole && task.status === "ready" && routeTasks.some(item => item.position === 8 && item.status === "done");
    return section(`<h2>Ознакомление с приказом о приёме</h2>
${employeeRole && !acknowledged ? '<p class="status late"><strong>ЗАБЕРИТЕ ТД В ОТДЕЛЕ КАДРОВ</strong></p>' : ""}
<p class="status ${acknowledged ? "status-done" : "late"}">${acknowledged ? "Ознакомился с приказом" : "Не ознакомился с приказом"}</p>
${canAcknowledge ? buttonForm(url + "complete/", "Ознакомился с приказом", task.revision) : ""}`);
  }
  if (task.position === 10) {
    const completed = task.status === "done";
    const cardReady = employee.card_ready;
    return section(`<h2>Рабочая учётная запись</h2>
<p class="status ${completed ? "status-done" : task.status === "ready" ? "status-review status-loading" : "status-waiting"}">${completed ? "Оформлено" : task.status === "ready" ? "В оформлении" : "Ожидает ознакомления с приказом"}</p>
${employeeRole ? `<p>Срок оформления — до двух дней после ознакомления с приказом.${!completed && employee.work_due_at ? ` До ${html(promptDate(employee.work_due_at))} по московскому времени.` : ""}</p>` : ""}
${employeeRole && completed ? `<dl class="credentials"><div><dt>Логин</dt><dd><code>${html(details.work_login || "demo-" + employee.username)}</code></dd></div>
<div><dt>Пароль</dt><dd><code>${html(details.work_password || "Demo-access-2026")}</code></dd></div></dl>` : ""}
${employeeRole ? `<h3>Кампусная карта</h3><p class="status ${employee.card_received || cardReady ? "status-done" : "late"}">${employee.card_received ? "Карта получена" : cardReady ? "Готова — заберите" : "Не готова"}</p>` : ""}`);
  }
  const report = employeeReports[task.position];
  if (report) {
    const recorded = task.employee_reported === 1;
    const isCard = task.position === 11;
    const mayReport = task.status === "ready" && (!isCard || campusCardReady(task));
    const update = employeeRole && mayReport ? buttonForm(url + "employee-report/",
      recorded ? "Отменить отметку" : report.button, task.revision,
      `<input type="hidden" name="reported" value="${recorded ? "0" : "1"}">`, recorded) : "";
    const staffCanAct = staffOnly(user) && task.status === "ready";
    const markReady = staffCanAct && !mayReport
      ? buttonForm(url + "card-ready/", "Карта готова", task.revision) : "";
    const confirm = staffCanAct && mayReport
      ? recorded ? buttonForm(url + "complete/", "Подтвердить выполнение", task.revision)
        : '<button type="button" class="button button-outline" disabled>Подтвердить выполнение</button>'
      : "";
    const awaitingPickup = staffCanAct && isCard && mayReport && !recorded
      ? '<p class="muted">Ожидает отметки сотрудника о получении.</p>' : "";
    return section(`<h2>${isCard ? "Выдача карты" : "Статус от сотрудника"}</h2><p>${employeeReportStatus(task)}</p>${awaitingPickup}${update}${markReady}${confirm}`);
  }
  return "";
}

function payrollRouteCompletion(user, employee, task, routeTasks) {
  if (task.position !== 12 || !staffOnly(user)) return "";
  const { count, done, percent, finished } = routeSummary(routeTasks, employee, user.demo_access);
  return `<section class="panel form-panel stack"><h2>Прогресс маршрута</h2>
<p class="metric"><strong>${percent}%</strong><span>Выполнено ${done} из ${count} обязательных этапов</span></p>
<progress max="100" value="${percent}" aria-label="Прогресс маршрута"></progress>
${employee.archived_at ? '<p class="status status-done" role="status">Маршрут в архиве УКО</p>'
  : finished ? buttonForm(`/staff/route/${employee.id}/archive/`, "Перенести в архив")
    : '<p class="muted">Перенос станет доступен после выполнения всех обязательных этапов.</p>'}
</section>`;
}

function taskPage(user, employee, task, files, events, location, routeTasks, message, status = 200) {
  const spec = [8,9].includes(task.position) ? [] : task.position === 2 && militaryRequired(employee) !== 1 ? [] : documentSpec(employee, task.position);
  const url = taskUrl(employee, task.position);
  const correction = task.status === "returned" ? events.find(event => event.action === "return") : null;
  const requiredRepairs = new Map(JSON.parse(correction?.corrections ?? "[]").map(item => [item.slot, item.version]));
  const isEmployee = user.role === "employee";
  const deadline = stageDue(employee, task);
  const canUpload = isEmployee && canEdit(task.status);
  const documents = spec.map((item, index) => {
    const slot = String(index);
    const versions = files.filter(file => file.slot === slot);
    const latest = versions[0];
    const correctionRequired = requiredRepairs.has(slot) && (!latest || latest.id === requiredRepairs.get(slot));
    return `<section class="file-slot"><h3>${html(item.label)}</h3>
<p class="muted">${item.required ? "Обязательно" : "По необходимости"}${isEmployee && item.url ? ` · <a href="${html(item.url)}">Бланк или инструкция</a>` : ""}</p>
${correctionRequired ? `<p class="errorlist">Загрузите исправленную версию${latest ? ": " + html(latest.original_name) : " файла"}.</p>` : ""}
${latest ? `<p class="file-name"><a href="/workflow-file/${latest.id}/">${html(latest.original_name)}</a></p>
${versions.length > 1 ? `<details><summary>Предыдущие версии</summary><ul>${versions.slice(1).map(file => `<li><a href="/workflow-file/${file.id}/">${html(file.original_name)}</a> · ${html(promptDate(file.uploaded_at))}</li>`).join("")}</ul></details>` : ""}` : '<p class="muted">Файл ещё не загружен.</p>'}
${canUpload ? `<form method="post" enctype="multipart/form-data" action="${url}upload/" class="upload-form">
<input type="hidden" name="slot" value="${slot}"><label class="sr-only" for="upload-${slot}">Файл для позиции ${html(item.label)}</label>
<input id="upload-${slot}" name="file" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" required>
<button class="button button-outline">${latest ? "Заменить файл" : "Загрузить"}</button></form>` : ""}</section>`;
  }).join("");
  const missing = spec.filter((item, index) => item.required && !files.some(file => file.slot === String(index)));
  const unrepaired = [...requiredRepairs].filter(([slot, version]) => {
    const latest = files.find(file => file.slot === slot);
    return !latest || latest.id === version;
  });
  const required = spec.filter(item => item.required).length;
  const submit = task.position === 1 && canUpload ? `<div class="document-submit">
<p id="files-status" role="status">Обязательные файлы: ${required - missing.length} из ${required}${unrepaired.length ? " · Нужно исправить: " + unrepaired.length : ""}</p>
${missing.length ? `<p class="muted">Не загружено: ${missing.map(item => html(item.label)).join(", ")}.</p>` : ""}
<form method="post" action="${url}submit/"><input type="hidden" name="revision" value="${task.revision}">
<button class="button button-primary" aria-describedby="files-status"${missing.length || unrepaired.length ? " disabled" : ""}>Отправить комплект на проверку</button></form></div>` : "";
  const review = staffOnly(user) && task.position === 1 && task.status === "review"
    ? `<section class="panel form-panel stack"><h2>Проверка комплекта</h2>
${buttonForm(url + "approve/", "Согласовать комплект", task.revision)}
${buttonForm(url + "return/", "Вернуть на исправление", task.revision,
      `<fieldset><legend>Позиции для исправления</legend>${spec.map((item, index) => `<label class="check-option"><input type="checkbox" name="slot" value="${index}">${html(item.label)}</label>`).join("")}</fieldset>
      ${textarea("comment", "Комментарий для сотрудника").replace("<textarea", "<textarea required")}`, true)}</section>` : "";
  const staffMedical = task.position === 3 && staffOnly(user);
  const medicalMark = staffMedical && ["ready", "done"].includes(task.status)
    ? `<section class="panel form-panel">${task.status === "done"
      ? buttonForm(url + "reopen/", "Отметить «Не пройдено»", task.revision, "", true)
      : buttonForm(url + "complete/", "Отметить «Пройдено»", task.revision)}</section>` : "";
  const confirm = !staffMedical && task.position > 1 && ![8,9].includes(task.position) && !employeeReports[task.position] && task.status === "ready" && canConfirmTask(user, task.position)
    ? `<section class="panel form-panel">${buttonForm(url + "complete/", "Подтвердить выполнение", task.revision,
      '<div class="field"><label for="completed_on">Дата выполнения (по необходимости)</label><input id="completed_on" name="completed_on" type="date"></div>')}</section>` : "";
  const wizard = isEmployee ? wizardLayout(employee, task, routeTasks) : null;
  const backlink = user.duty ? "/duties/" : `/staff/route/${employee.id}/`;
  return page(task.title, `${wizard?.header ?? `<a class="back" href="${backlink}">${user.duty ? "К задачам подразделения" : "К маршруту сотрудника"}</a>`}
<div class="page-heading"><h1>${html(task.title)}</h1><p class="muted">${html(employee.full_name)} · ${html(employee.department)}</p>
<p><span class="status status-${html(task.status)}">${html(taskStatusLabel(task))}</span></p>
${!finalStatus(task.status) && task.status !== "waiting" && deadline ? `<p>${deadlineBadge(deadline)}</p>` : ""}
${task.status === "waiting" ? `<p class="muted">${html(task.position === 2 && militaryRequired(employee) == null ? "УКО уточнит необходимость воинского учёта." :
    "Сначала завершите: " + (blockedTaskNames(employee, task.position, routeTasks).join(", ") || "предыдущий обязательный этап") + ".")}</p>` : ""}</div>
${isEmployee && task.position > 1 && !binaryProcedure(task.position) && ![8, 9].includes(task.position) && task.status === "ready" ? `<p class="muted">Выполнение подтверждает ${html(user.demo_access && demoRecordedPositions.includes(task.position) ? "кадровик УКО" : ownerLabel(task.position))}.</p>` : ""}
${isEmployee ? `<p><a href="/pass-request/">Разовый пропуск</a> · ${passStatus(employee.details?.pass_state)}</p>` : ""}
${errorMessage(message)}${correction ? `<section class="panel form-panel return-note"><h2>Что нужно исправить</h2><p class="message-text">${html(correction.note)}</p></section>` : ""}
<div class="stack">${!staffOnly(user) ? `<section class="panel form-panel"><h2>Инструкция</h2>
${task.position === 2 && militaryRequired(employee) !== 1 ? `<p>${militaryRequired(employee) === 0 ? "Этот этап не входит в маршрут сотрудника." : "Обратитесь в УКО, если нужно уточнить сведения."}</p>`
  : `<p>${html(taskDescription(task))}</p>${locationInfo(task.position, location)}`}
${task.position > 1 ? taskLinks(task) : ""}
${isEmployee && task.position === 3 && ["ready","done"].includes(task.status) ? '<p><a class="button button-outline" href="/employee/referral/">Открыть направление</a></p>' : ""}</section>` : ""}
${spec.length ? `<section class="panel form-panel stack"><h2>${task.position === 1 ? "Документы комплекта" : "Подтверждение этапа"}</h2>${canUpload ? '<p class="muted">До 5 МБ на файл. Форматы PDF, DOC, DOCX, PNG, JPG.</p>' : ""}${submit}${documents}</section>` : ""}
${review}${confirm}${medicalMark}${specialTaskControls(user,employee,task,routeTasks)}${payrollRouteCompletion(user, employee, task, routeTasks)}</div>${wizard?.footer ?? ""}`,
  { account: user, status, layout: wizard ? "wizard-layout" : "" });
}

const localRulesTask = {
  position: 14, code: "local-rules", title: "Ознакомление с локальными нормативными актами",
  description: "Получите у УКО действующие локальные акты и подтвердите ознакомление.",
  status: "waiting", resources: [],
};
const taskDependencies = {
  2: [1], 3: [1], 4: [1], 5: [1], 6: [1], 7: [1],
  14: [1, 3], 8: [1, 3, 14], 9: [8],
  10: [2, 3, 4, 5, 6, 7, 9], 11: [2, 3, 4, 5, 6, 7, 9], 12: [2, 3, 4, 5, 6, 7, 9],
};
const taskReadySql = `employee_id = ? AND status = 'waiting' AND (${Object.entries(taskDependencies).map(([position, dependencies]) =>
  `(position=${position} AND NOT EXISTS (SELECT 1 FROM onboarding_tasks d
    WHERE d.employee_id=onboarding_tasks.employee_id AND d.position IN (${dependencies.join(",")})
    AND d.status NOT IN ('done','skipped')
    AND (d.position<>2 OR NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id=d.employee_id AND a.military_required=0)))${position === "2" ? " AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=onboarding_tasks.employee_id AND a.military_required=1)" : ""})`
).join(" OR ")})`;

function openTasks(db, actor, employee) {
  return [
    db.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, occurred_at, from_status, to_status)
      SELECT employee_id, position, ?, 'ready', ?, 'waiting', 'ready' FROM onboarding_tasks WHERE ${taskReadySql}`).bind(actor.id, Date.now(), employee.id),
    db.prepare(`UPDATE onboarding_tasks SET status = 'ready', revision = revision + 1 WHERE ${taskReadySql}`).bind(employee.id),
  ];
}

async function changeTask(db, actor, employee, task, action, status, comment = "", corrections = []) {
  const match = "employee_id = ? AND position = ? AND revision = ? AND status = ?";
  const args = [employee.id, task.position, task.revision, task.status];
  const statements = [
    db.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, note, corrections, occurred_at, from_status, to_status)
      SELECT employee_id, position, ?, ?, ?, ?, ?, ?, ? FROM onboarding_tasks WHERE ${match}`)
      .bind(actor.id, action, comment, JSON.stringify(corrections), Date.now(), task.status, status, ...args),
  ];
  if (task.position === 10 && status === "done") {
    statements.push(db.prepare(`INSERT INTO onboarding_details(employee_id, work_login, work_password)
      SELECT employee_id, ?, ? FROM onboarding_tasks WHERE ${match}
      ON CONFLICT(employee_id) DO UPDATE SET work_login=excluded.work_login, work_password=excluded.work_password`)
      .bind("demo-" + employee.username.slice(-10), randomHex(8), ...args));
  }
  if (action === "reopen") {
    statements.push(db.prepare(`UPDATE accounts SET archived_at=NULL WHERE id=?
      AND archived_at IS NOT NULL AND EXISTS (SELECT 1 FROM onboarding_tasks WHERE ${match})`)
      .bind(employee.id, ...args));
    const affected = `employee_id=? AND position IN (11,12) AND status='ready'
      AND EXISTS (SELECT 1 FROM onboarding_tasks WHERE ${match})`;
    statements.push(
      db.prepare(`INSERT INTO workflow_events(employee_id,position,actor_id,action,occurred_at,from_status,to_status)
        SELECT employee_id,position,?,'waiting',?,'ready','waiting' FROM onboarding_tasks WHERE ${affected}`)
        .bind(actor.id, Date.now(), employee.id, ...args),
      db.prepare(`UPDATE onboarding_tasks SET status='waiting', revision=revision+1 WHERE ${affected}`)
        .bind(employee.id, ...args),
    );
  }
  const taskUpdate = statements.length;
  statements.push(
    db.prepare(`UPDATE onboarding_tasks SET status = ?, revision = revision + 1 WHERE ${match}`).bind(status, ...args),
    ...openTasks(db, actor, employee),
  );
  const result = await db.batch(statements);
  return result[taskUpdate].meta.changes === 1;
}

async function readUpload(request) {
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data;") || !request.body) return null;
  const reader = request.body.getReader();
  const limit = maxFileSize + 32768;
  const chunks = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return await new Response(new Blob(chunks), { headers: { "Content-Type": type } }).formData();
  } catch {
    return null;
  }
}

async function fileType(file) {
  const extension = file.name.toLowerCase().split(".").pop();
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const signatures = {
    pdf: ["application/pdf", [37, 80, 68, 70, 45]],
    png: ["image/png", [137, 80, 78, 71, 13, 10, 26, 10]],
    jpg: ["image/jpeg", [255, 216, 255]],
    jpeg: ["image/jpeg", [255, 216, 255]],
    doc: ["application/msword", [208, 207, 17, 224, 161, 177, 26, 225]],
    docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", [80, 75, 3, 4]],
  };
  if (!Object.hasOwn(signatures, extension)) return null;
  const [type, signature] = signatures[extension];
  return signature.every((value, index) => bytes[index] === value) ? type : null;
}

async function upload(env, employee, task, request) {
  const spec = documentSpec(employee, task.position);
  const form = await readUpload(request);
  const file = form?.get("file");
  const slot = form?.get("slot");
  if (typeof slot !== "string" || !/^(0|[1-9]\d?)$/.test(slot) || !spec[Number(slot)] ||
      !file || typeof file === "string" || !file.size || file.size > maxFileSize) {
    return "Выберите файл для нужной позиции. Максимальный размер — 5 МБ.";
  }
  const type = await fileType(file);
  if (!type) return "Поддерживаются PDF, DOC, DOCX, PNG и JPEG с корректным форматом файла.";
  const title = Array.from(file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_")).slice(0, 160).join("");
  const saved = await persistFile(env, employee, task, slot, title, type, await file.arrayBuffer());
  return saved ? null : "Статус этапа изменился. Обновите страницу.";
}

async function persistFile(env, employee, task, slot, title, type, bytes) {
  const key = crypto.randomUUID();
  await env.FILES.put(key, bytes);
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT INTO file_versions(employee_id, position, slot, object_key, original_name, content_type, size, uploaded_at)
      SELECT employee_id, position, ?, ?, ?, ?, ?, ? FROM onboarding_tasks
      WHERE employee_id = ? AND position = ? AND status IN ('ready', 'returned')`)
      .bind(slot, key, title, type, bytes.byteLength, Date.now(), employee.id, task.position),
    env.DB.prepare(`UPDATE onboarding_tasks SET revision = revision + 1 WHERE employee_id = ? AND position = ?
      AND EXISTS (SELECT 1 FROM file_versions WHERE object_key = ?)`).bind(employee.id, task.position, key),
  ]);
  if (result[0].meta.changes === 1) return true;
  await env.FILES.delete(key);
  return false;
}

async function loadFile(request, env, account, id) {
  const found = await env.DB.prepare("SELECT * FROM file_versions WHERE id = ?").bind(id).first();
  const employee = found && await employeeFor(env.DB, account, found.employee_id);
  if (!employee || !taskAllowed(account, found.position) || (found.position === 2 && militaryRequired(employee) !== 1)) {
    return problem("Файл недоступен", "Проверьте ссылку и права доступа.", 404, account);
  }
  if (account.duty) {
    const task = await taskFor(env.DB, found.employee_id, found.position);
    if (!["ready", "done"].includes(task?.status)) return problem("Файл недоступен", "Этап ещё не открыт.", 404, account);
  }
  const object = await env.FILES.get(found.object_key);
  if (!object) return problem("Файл недоступен", "Попробуйте обновить страницу.", 404, account);
  const filename = encodeURIComponent(found.original_name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(object.body, {
    headers: {
      ...sharedHeaders, "Content-Type": found.content_type, "Content-Length": String(object.size),
      "Content-Disposition": `attachment; filename="document"; filename*=UTF-8''${filename}`,
    },
  });
}

async function taskEndpoint(request, env, account, employee, position, action) {
  if (position === 2 && militaryRequired(employee) === 0 && account.role === "employee") return redirect("/employee/checklist/");
  const storedTask = await taskFor(env.DB, employee.id, position);
  const task = storedTask && visibleMilitaryTask(employee, storedTask);
  if (!task || (account.duty && !["ready", "done"].includes(task.status))) {
    return problem("Этап недоступен", "Откройте список доступных задач.", 404, account);
  }
  const url = taskUrl(employee, position);
  if (position === 2 && militaryRequired(employee) !== 1 && ((request.method !== "GET" && action !== "navigate") || account.duty)) {
    return problem("Этап недоступен", "Этот этап доступен сотрудникам, которым назначен воинский учёт.", 403, account);
  }
  const show = async (reason, status) => {
    const [files, events, locations, routeTasks] = await Promise.all([
      filesFor(env.DB, employee.id, position), eventsFor(env.DB, employee.id, position),
      directoryFor(env.DB, employee.issued_by),
      Promise.resolve(employeeTaskQuery(env.DB, employee.id).all()).then(result => result.results),
    ]);
    const hideFiles = position === 2 && militaryRequired(employee) !== 1;
    const [details, card, order] = await Promise.all([
      detailsFor(env.DB, employee.id),
      position === 10 ? taskFor(env.DB, employee.id, 11) : null,
      position === 10 ? env.DB.prepare(`SELECT MAX(occurred_at) AS completed_at FROM workflow_events
        WHERE employee_id=? AND position=9 AND to_status='done'`).bind(employee.id).first() : null,
    ]);
    return taskPage(account, { ...employee, details, card_ready: campusCardReady(card), card_received: card?.employee_reported === 1,
      work_due_at: order?.completed_at ? order.completed_at + 2 * 86400000 : null },
    position === 8 ? { ...task, contract_ready: details.contract_ready } : task, hideFiles ? [] : files, events, locations[position], routeTasks.map(item => visibleMilitaryTask(employee, item)), reason, status);
  };
  if (request.method === "GET" && !action) {
    if (account.role === "employee" && !account.wizard_position
        && ["ready", "review", "returned", "done"].includes(task.status)) {
      await env.DB.prepare("UPDATE accounts SET wizard_position = ? WHERE id = ? AND wizard_position IS NULL")
        .bind(task.position, account.id).run();
    }
    return show();
  }
  if (request.method !== "POST" || !action) return problem("Действие недоступно", "Вернитесь в карточку этапа.", 405, account);

  const employeeRole = account.role === "employee";
  if (action === "navigate") {
    return employeeRole ? moveEmployeeStep(env.DB, account, task, request)
      : problem("Нет доступа", "Пошаговое прохождение доступно в кабинете сотрудника.", 403, account);
  }
  if (action === "upload") {
    if (!employeeRole || !canEdit(task.status) || !hasUploads(position)) {
      return problem("Загрузка недоступна", "Проверьте статус этапа.", 403, account);
    }
    const error = await upload(env, employee, task, request);
    return error ? show(error, 400) : redirect(url);
  }

  const form = await readForm(request);
  if (!form) return show("Не удалось прочитать данные формы.", 400);
  if (form.get("revision") !== String(task.revision)) return show("Данные обновились. Проверьте карточку и повторите действие.", 409);
  if (["contract-ready", "complete", "card-ready", "employee-report"].includes(action)) {
    const { results } = await employeeTaskQuery(env.DB, employee.id).all();
    if (blockedTaskNames(employee, position, results).length) return show("Сначала завершите предыдущие обязательные этапы.", 409);
  }

  if (action === "contract-ready" && staffOnly(account) && position === 8 && task.status === "ready") {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO onboarding_details(employee_id,contract_ready)
        SELECT employee_id,1 FROM onboarding_tasks WHERE employee_id=? AND position=8 AND status='ready' AND revision=?
        ON CONFLICT(employee_id) DO UPDATE SET contract_ready=1 WHERE contract_ready=0`).bind(employee.id, task.revision),
      env.DB.prepare(`INSERT INTO workflow_events(employee_id,position,actor_id,action,occurred_at)
        SELECT ?,8,?,'contract_ready',? WHERE changes()=1`).bind(employee.id, account.id, Date.now()),
    ]);
    return redirect(url);
  }
  if (action === "card-ready") {
    if (!staffOnly(account) || position !== 11 || task.status !== "ready") {
      return problem("Действие недоступно", "Готовность карты отмечает УКО на открытом этапе.", 403, account);
    }
    if (campusCardReady(task)) return redirect(url);
    const [result] = await env.DB.batch([
      env.DB.prepare(`UPDATE onboarding_tasks SET card_ready=1, revision=revision+1
        WHERE employee_id=? AND position=11 AND revision=? AND status='ready' AND card_ready=0`)
        .bind(employee.id, task.revision),
      env.DB.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, occurred_at)
        SELECT ?, 11, ?, 'card_ready', ? WHERE changes()=1`)
        .bind(employee.id, account.id, Date.now()),
    ]);
    return result.meta.changes ? redirect(url) : show("Данные обновились. Проверьте карточку и повторите действие.", 409);
  }
  if (action === "employee-report") {
    const report = employeeReports[position];
    const value = form.get("reported");
    if (!employeeRole || !report || task.status !== "ready" || !["0", "1"].includes(value)
        || (position === 11 && !campusCardReady(task))) {
      return problem("Действие недоступно", "Статус доступно отметить сотруднику на открытом этапе.", 403, account);
    }
    const recorded = Number(value);
    if (task.employee_reported === recorded) return redirect(url);
    const [result] = await env.DB.batch([
      env.DB.prepare(`UPDATE onboarding_tasks SET employee_reported=?, revision=revision+1
        WHERE employee_id=? AND position=? AND revision=? AND status='ready'`)
        .bind(recorded, employee.id, position, task.revision),
      env.DB.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, occurred_at, note)
        SELECT ?, ?, ?, 'employee_report', ?, ? WHERE changes()=1`)
        .bind(employee.id, position, account.id, Date.now(), recorded ? report.yes : report.no),
    ]);
    return result.meta.changes ? redirect(url) : show("Данные обновились. Проверьте карточку и повторите действие.", 409);
  }
  let status;
  let comment = "";
  let corrections = [];
  if (action === "submit" && employeeRole && position === 1 && canEdit(task.status)) {
    const [files, events] = await Promise.all([filesFor(env.DB, employee.id, position), eventsFor(env.DB, employee.id, position)]);
    const latest = slot => files.find(file => file.slot === slot)?.id ?? null;
    const returned = task.status === "returned" && events.find(event => event.action === "return");
    if (documentSpec(employee, position).some((item, index) => item.required && !latest(String(index)))
      || (returned && JSON.parse(returned.corrections).some(item => !latest(item.slot) || latest(item.slot) === item.version))) {
      return show("Загрузите обязательные файлы и замените документы, отмеченные кадровиком.", 400);
    }
    status = "review";
  } else if (position === 1 && staffOnly(account) && task.status === "review" && ["approve", "return"].includes(action)) {
    if (action === "approve") {
      const files = await filesFor(env.DB, employee.id, position);
      if (documentSpec(employee, position).some((item, index) => item.required && !files.some(file => file.slot === String(index)))) {
        return show("В комплекте отсутствует обязательный файл. Верните комплект на исправление.", 409);
      }
    }
    status = action === "approve" ? "done" : "returned";
    if (action === "return") {
      comment = (form.get("comment") ?? "").trim();
      const slots = [...new Set(form.getAll("slot"))];
      const spec = documentSpec(employee, position);
      if (!comment || comment.length > 1500 || !slots.length || slots.some(slot => !/^(0|[1-9]\d?)$/.test(slot) || !spec[Number(slot)])) {
        return show("Выберите позиции для исправления и напишите комментарий.", 400);
      }
      const files = await filesFor(env.DB, employee.id, position);
      corrections = slots.map(slot => ({ slot, version: files.find(file => file.slot === slot)?.id ?? null }));
    }
  } else if (action === "complete" && position > 1 && task.status === "ready" && ((![8,9].includes(position) && canConfirmTask(account, position)) || (employeeRole && position===8 && (await detailsFor(env.DB,employee.id)).contract_ready) || (employeeRole && position===9 && (await taskFor(env.DB,employee.id,8))?.status==="done") || (employeeRole && position===14))) {
    if (employeeReports[position] && task.employee_reported !== 1) {
      return show("Дождитесь отметки сотрудника.", 409);
    }
    const day = form.get("completed_on") ?? "";
    if ((position === 14 && (!validDay(day) || day > moscowDay())) || (day && !validDay(day))) return show("Проверьте дату выполнения.", 400);
    if (day) comment = "Дата выполнения — " + day.split("-").reverse().join(".");
    status = "done";
    action = "done";
  } else if (action === "reopen" && task.status === "done" && (account.duty || (position === 3 && staffOnly(account))) && canConfirmTask(account, position)) {
    status = "ready";
    action = "reopen";
  } else {
    return problem("Действие недоступно", "У вашей роли нет доступа к этому действию или изменился статус этапа.", 403, account);
  }
  return (await changeTask(env.DB, account, employee, task, action, status, comment, corrections))
    ? redirect(account.duty && form.get("return_to") === "queue" ? "/duties/" : url)
    : problem("Карточка обновилась", "Откройте этап заново, чтобы увидеть его текущий статус.", 409, account);
}

function staffNavigation(account) {
  const home = account?.duty === "admin" ? '<a href="/demo-admin/">Администрирование</a>' : '<a href="/staff/">Сотрудники</a>';
  return `<nav class="staff-nav" aria-label="Управление онбордингом">
${home}<a href="/staff/duties/">Ответственные</a>
<a href="/staff/directory/">Справочник</a><a href="/staff/templates/">Комплекты документов</a>
<a href="/staff/categories/">Категории приёма</a></nav>`;
}

async function updateEmployeeDetails(request, env, account, employee) {
  const form = await readForm(request);
  const values = employeeDetailsValues(form);
  if (!validEmployeeDetails(values, employee.department)) {
    return staffRoute(env, account, employee, values, "Проверьте ФИО, кафедру, серию и номер паспорта и контактные данные.");
  }
  const db = env.DB;
  const [updated] = await db.batch([
    db.prepare("UPDATE accounts SET full_name=?, department=? WHERE id=? AND issued_by=?")
      .bind(values.fullName, values.department, employee.id, account.id),
    db.prepare(`INSERT INTO onboarding_details(employee_id,passport_series,passport_number,email,phone,education)
      SELECT id,?,?,?,?,? FROM accounts WHERE id=? AND issued_by=?
      ON CONFLICT(employee_id) DO UPDATE SET passport_series=excluded.passport_series, passport_number=excluded.passport_number,
      email=excluded.email, phone=excluded.phone, education=excluded.education`)
      .bind(values.passportSeries, values.passportNumber, values.email, values.phone, values.education, employee.id, account.id),
  ]);
  if (!updated.meta.changes) return problem("Карточка недоступна", "Откройте список сотрудников.", 404, account);
  return redirect(`/staff/route/${employee.id}/`);
}

const proceduresHiddenInStaffRoute = [3, 4, 5, 6, 7];

async function staffRoute(env, account, employee, submittedValues, message) {
  const [{ results: storedTasks }, events, details] = await Promise.all([
    employeeTaskQuery(env.DB, employee.id).all(),
    eventsFor(env.DB, employee.id, null, proceduresHiddenInStaffRoute),
    detailsFor(env.DB, employee.id),
  ]);
  const tasks = storedTasks.map(task =>
    visibleMilitaryTask(employee, task.position === 8 ? { ...task, contract_ready: details.contract_ready } : task));
  const progress = routeSummary(tasks, employee, account.demo_access);
  const next = nextStage(employee, tasks);
  const instructions = tasks.filter(task => [4, 5, 6, 7].includes(task.position) && task.status !== "skipped");
  const medical = tasks.find(task => task.position === 3);
  const values = submittedValues ?? { fullName: employee.full_name, department: employee.department,
    passportSeries: details.passport_series, passportNumber: details.passport_number,
    email: details.email, phone: details.phone, education: details.education };
  const pass = details.pass_state ?? "none";
  return page("Маршрут сотрудника", `<p><a class="back" href="/staff/">К сотрудникам</a></p><div class="workspace-heading"><div><p class="kicker">Кабинет УКО</p>
<h1>${html(employee.full_name)}</h1><p class="muted">${html(employee.department)}${employee.position_title ? " · " + html(employee.position_title) : ""}</p>
<p><strong class="status ${progress.finished ? "status-done" : progress.overdue ? "late" : "status-waiting"}">${employee.archived_at ? "В архиве" : progress.finished ? "Завершён · ожидает переноса в архив" : progress.overdue ? "Просрочено" : "Оформление продолжается"}</strong>${employee.start_date ? ` · Выход ${businessDay(employee.start_date)}` : ""}</p>
${next && !progress.finished ? `<p><strong>${html(next.title)}</strong> · ${html(next.actor)}${next.due ? " · " + deadlineText(next.due) : ""}</p>` : ""}</div></div>
<div class="stack">
${progress.lateStages.length ? `<section class="panel form-panel" aria-labelledby="overdue-stages">
<h2 id="overdue-stages">Просроченные этапы</h2>${stageDeadlines(employee, progress.lateStages)}</section>` : ""}
<section class="panel pass-panel card-pass"><div><h2>Разовый пропуск</h2>${passStatus(pass)}</div>
${pass !== "none" ? `<a class="button button-outline" href="/pass-request/${employee.id}/">Открыть заявку</a>` : ""}</section>
<section class="panel form-panel"><h2>Сведения о сотруднике</h2>
<dl class="pass-data employee-data"><div><dt>Паспорт</dt><dd>${details.passport_series || details.passport_number ? `<details><summary><span aria-hidden="true">••••</span> Показать</summary>${html([details.passport_series, details.passport_number].filter(Boolean).join(" "))}</details>` : "—"}</dd></div>
<div><dt>Почта</dt><dd>${html(details.email || "—")}</dd></div>
<div><dt>Телефон</dt><dd>${html(details.phone || "—")}</dd></div><div><dt>Образование</dt><dd>${html(details.education || "—")}</dd></div></dl>
<details${message ? " open" : ""}><summary>Редактировать карточку</summary>
<form action="/staff/route/${employee.id}/details/" method="post" class="stack">${errorMessage(message)}
${employeeDetailsFields(values, employee.department)}
<div><button class="button button-primary">Сохранить карточку</button></div></form></details></section>
<section class="panel form-panel"><h2>Этапы оформления</h2>
<p class="muted">Медосмотр: ${medical ? `<a href="${taskUrl(employee, 3)}">${html(taskStatusLabel(medical))}</a>` : "Не требуется"} · Инструктажи: ${instructions.filter(task => task.status === "done").length} из ${instructions.length}</p>
<p><strong>${progress.percent}%</strong> · выполнено ${progress.done} из ${progress.count} этапов</p>
<progress max="100" value="${progress.percent}" aria-label="Прогресс маршрута"></progress>
<ul class="staff-tasks">${tasks.filter(task => task.position !== 13 && !proceduresHiddenInStaffRoute.includes(task.position)
  && (militaryRequired(employee) !== 0 || task.position !== 2)).map(task => {
    const deadline = stageDue(employee, task);
    return `<li><a href="${taskUrl(employee, task.position)}">${html(task.title)}</a> <span class="status status-${html(task.status)}">${html(statuses[task.status])}</span>
${employeeReportStatus(task)}
${!finalStatus(task.status) && task.status !== "waiting" && deadline ? deadlineBadge(deadline) : ""}</li>`;
  }).join("")}</ul></section>
<section class="panel form-panel stack"><h2>Действия кадровика</h2>
<p class="muted">При выдаче нового пароля текущий пароль и активные сеансы сотрудника будут сброшены.</p>
${buttonForm(`/staff/route/${employee.id}/reset/`, "Выдать новый пароль", undefined, "", true)}</section>
${progress.finished || employee.archived_at ? `<section class="panel form-panel stack" aria-labelledby="archive-route-heading">
<h2 id="archive-route-heading">Архив карточки</h2>
${employee.archived_at ? '<p class="status status-done" role="status">Маршрут в архиве УКО</p>'
  : buttonForm(`/staff/route/${employee.id}/archive/`, "Перенести в архив")}
</section>` : ""}
${events.length ? `<section class="panel form-panel"><h2>История маршрута</h2>${eventList(events, true)}</section>` : ""}</div>`, { account, status: message ? 400 : 200 });
}

async function staffExport(env, account, employee) {
  const prep = env.DB.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, occurred_at)
    SELECT employee_id, position, ?, 'export', ? FROM onboarding_tasks WHERE employee_id = ? AND position = 1 AND status = 'done'`)
    .bind(account.id, Date.now(), employee.id);
  if ((await prep.run()).meta.changes !== 1) return problem("Выгрузка недоступна", "Сначала согласуйте комплект документов.", 409, account);
  const csvCell = value => {
    const text = String(value ?? "");
    const safe = /^\s*[=+\-@\t\r]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const rows = [
    ["Сотрудник", "Подразделение", "Категория", "Логин", "Статус комплекта", "Тип выгрузки"],
    [employee.full_name, employee.department, routes.labels[employee.route_type], employee.username, "Согласовано", "Для проверки"],
  ].map(row => row.map(csvCell).join(";")).join("\r\n");
  return new Response("\uFEFF" + rows + "\r\n", { headers: {
    ...sharedHeaders, "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="onboarding-demo-1c.csv"',
  } });
}

async function resetEmployee(env, account, employee, origin) {
  const password = randomHex(12);
  await env.DB.prepare("UPDATE accounts SET password_hash = ?, must_change = 1, session_version = session_version + 1 WHERE id = ?")
    .bind(await passwordHash(password), employee.id).run();
  return issuedPage(account, { username: employee.username, fullName: employee.full_name, department: employee.department,
    signInUrl: new URL("/sign-in/", origin).href }, password);
}

async function dutyPage(env, account) {
  const [label, position] = staffDuties[account.duty];
  const day = Date.parse(moscowDay() + "T00:00:00+03:00");
  const week = day - 6 * 86400000;
  const month = day - 29 * 86400000;
  const { results } = await env.DB.prepare(`SELECT t.employee_id AS id, t.position, t.status, t.revision, a.full_name, a.department,
    (SELECT MAX(occurred_at) FROM workflow_events WHERE employee_id=a.id AND position=t.position AND to_status='done') AS completed_at
    FROM onboarding_tasks t JOIN accounts a ON t.employee_id=a.id
    WHERE a.issued_by=? AND t.position=? AND (t.position<>2 OR a.military_required=1) AND t.status IN ('ready','done')
    ORDER BY t.status DESC, a.created_at DESC`).bind(account.issued_by, position).all();
  const waiting = results.filter(task => task.status === "ready");
  const completed = results.filter(task => task.status === "done");
  const within = start => completed.filter(task => task.completed_at >= start && task.completed_at < day + 86400000).length;
  const list = (title, items, done) => `<section class="panel form-panel"><h2>${title}</h2>
${items.length ? `<ul class="staff-tasks">${items.map(task => `<li><a href="${taskUrl(task, position)}">${html(task.full_name)}</a> · ${html(task.department)}
<span class="status ${done ? "status-done" : "status-waiting"}">${done ? "Пройдено" : "Не пройдено"}</span>
${buttonForm(taskUrl(task, position) + (done ? "reopen/" : "complete/"), done ? "Отметить «Не пройдено»" : "Отметить «Пройдено»",
    task.revision, '<input type="hidden" name="return_to" value="queue">', done)}</li>`).join("")}</ul>` : '<p class="muted">Список пуст.</p>'}</section>`;
  return page(instructorDuties.has(account.duty) ? "Кабинет инструктора" : "Задачи подразделения",
    `<div class="page-heading">${instructorDuties.has(account.duty) ? '<p class="kicker">Кабинет инструктора</p>' : ""}<h1>${html(label)}</h1></div>
<div class="stack"><section class="panel form-panel"><h2>Статистика подразделения</h2>
<div class="analytics-grid"><p>Прошли за неделю <strong>${within(week)}</strong></p>
<p>Прошли за месяц <strong>${within(month)}</strong></p><p>В очереди <strong>${waiting.length}</strong></p></div></section>
${list("Ожидают прохождения", waiting, false)}${list("Прошли процедуру", completed, true)}</div>`, { account });
}

async function dutyManagement(request, env, account, origin) {
  const db = env.DB;
  const owner = settingsOwner(account);
  const roles = staffOnly(account) ? allDuties : staffDuties;
  const availableRoles = Object.fromEntries(Object.entries(roles).filter(([role]) =>
    !account.demo_access || !demoRecordedDuties.has(role)));
  let message = "";
  if (request.method === "POST") {
    const data = await readForm(request);
    const duty = data?.get("duty");
    const id = data?.get("submission_id");
    const name = (data?.get("full_name") ?? "").trim();
    if (!Object.hasOwn(availableRoles, duty ?? "") || !name || name.length > 150 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id ?? "")) {
      message = "Укажите имя и роль.";
    } else {
      const username = "fu-" + id.replaceAll("-", "");
      const password = randomHex(12);
      const result = await db.prepare(`INSERT INTO accounts
        (id, username, password_hash, role, duty, must_change, full_name, department, issued_by, created_at)
        VALUES (?, ?, ?, 'hr', ?, 1, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
        .bind(id, username, await passwordHash(password), duty, name, availableRoles[duty][0], owner, Date.now()).run();
      return result.meta.changes === 1 ? issuedPage(account, { username, fullName: name, department: availableRoles[duty][0],
        signInUrl: new URL("/sign-in/", origin).href }, password) : redirect("/staff/duties/");
    }
  }
  const { results } = await db.prepare("SELECT * FROM accounts WHERE issued_by = ? AND duty <> '' ORDER BY created_at DESC LIMIT 200")
    .bind(owner).all();
  const operators = results.filter(operator => Object.hasOwn(availableRoles, operator.duty));
  return page("Ответственные", `${staffNavigation(account)}<div class="page-heading"><h1>Ответственные подразделения</h1></div>
<div class="stack"><section class="panel form-panel"><h2>Выдать доступ ответственному</h2>
<form action="/staff/duties/" method="post" class="stack">${errorMessage(message)}
<input type="hidden" name="submission_id" value="${crypto.randomUUID()}">
${field("full_name", "Имя ответственного")}
<div class="field"><label for="duty">Подразделение</label><select required name="duty" id="duty">
${options(Object.fromEntries(Object.entries(availableRoles).map(([key, [title]]) => [key, title])), "Выберите подразделение")}</select></div>
<div><button class="button button-primary">Выдать доступ</button></div></form></section>
<section class="panel form-panel"><h2>Действующие учётные записи</h2>
${operators.length ? `<ul class="staff-tasks">${operators.map(user => `<li>${html(user.full_name)} · ${html(availableRoles[user.duty][0])} · <code>${html(user.username)}</code></li>`).join("")}</ul>` : '<p class="muted">Учётных записей пока нет.</p>'}</section></div>`, { account, layout: "narrow", status: message ? 400 : 200 });
}

async function directoryPage(request, env, account, url) {
  const tasks = routes.tasks.faculty;
  const position = Number(url.searchParams.get("stage") ?? 3);
  const task = tasks.find(item => item.position === position);
  if (!task) return redirect("/staff/directory/");
  const locations = await directoryFor(env.DB, settingsOwner(account));
  const location = locations[position] ?? {};
  let message = "";
  if (request.method === "POST") {
    const form = await readForm(request);
    if (!form) return problem("Данные недоступны", "Повторите сохранение справочника.", 400, account);
    const values = ["address", "hours", "contact", "instructions"].map(key => (form.get(key) ?? "").trim());
    if (values.some(item => item.length > 300)) message = "Сократите сведения до 300 символов на поле.";
    else {
      await env.DB.prepare(`INSERT INTO directory VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(owner_id, position) DO UPDATE SET address=excluded.address, hours=excluded.hours,
        contact=excluded.contact, instructions=excluded.instructions`).bind(settingsOwner(account), position, ...values).run();
      return redirect(`/staff/directory/?stage=${position}&saved=1`);
    }
  }
  return page("Справочник", `${staffNavigation(account)}<div class="page-heading"><h1>Справочник по этапам</h1>
<p class="muted">Укажите адрес, кабинет, часы приёма и контакты по данным университета.</p></div>
<div class="stack"><nav class="section-links" aria-label="Этапы">${tasks.map(item => `<a href="/staff/directory/?stage=${item.position}"${item.position === position ? ' aria-current="page"' : ""}>${html(item.title)}</a>`).join("")}</nav>
<form method="post" action="/staff/directory/?stage=${position}" class="panel form-panel stack">
<h2>${html(task.title)}</h2>${errorMessage(message)}${url.searchParams.has("saved") ? '<p class="status status-done" role="status">Изменения сохранены</p>' : ""}
${["address", "hours", "contact"].map((key, index) => {
    const label = ["Адрес и кабинет", "Часы приёма", "Ответственный и контакты"][index];
    return textarea(key, label, location[key], 300);
  }).join("")}
${textarea("instructions", "Инструкция для сотрудника", location.instructions, 300)}
<div><button class="button button-primary">Сохранить</button></div></form></div>`, { account, layout: "narrow", status: message ? 400 : 200 });
}

async function savedSpec(db, owner, category) {
  const stored = await db.prepare("SELECT spec FROM document_templates WHERE owner_id = ? AND category = ?")
    .bind(owner, category).first();
  return stored ? JSON.parse(stored.spec) : defaultSpec(category);
}

function safeTemplateUrl(raw) {
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password &&
      ["www.fa.ru", "fa.ru"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

async function templatesPage(request, env, account, url) {
  const category = url.searchParams.get("category") ?? "faculty";
  if (!Object.hasOwn(routes.labels, category)) return redirect("/staff/templates/");
  let rows = await savedSpec(env.DB, settingsOwner(account), category);
  let message = "";
  if (request.method === "POST") {
    const form = await readForm(request, 16384);
    if (!form) return problem("Данные недоступны", "Проверьте размер шаблона и повторите сохранение.", 400, account);
    const submitted = Array.from({ length: 10 }, (_, index) => ({
      label: (form.get(`label_${index}`) ?? "").trim(),
      url: (form.get(`link_${index}`) ?? "").trim(),
      required: form.get(`required_${index}`) === "yes",
    }));
    rows = submitted.filter(item => item.label || item.url || item.required);
    if (!rows.some(item => item.required) || rows.some(item => !item.label || item.label.length > 160 || item.url.length > 500 || !safeTemplateUrl(item.url))) {
      message = "Укажите названия позиций и отметьте хотя бы одну обязательную. Для ссылок используйте HTTPS-адреса сайта Финансового университета.";
    } else {
      await env.DB.prepare(`INSERT INTO document_templates VALUES (?, ?, ?)
        ON CONFLICT(owner_id, category) DO UPDATE SET spec=excluded.spec`).bind(settingsOwner(account), category, JSON.stringify(rows)).run();
      return redirect(`/staff/templates/?category=${category}&saved=1`);
    }
  }
  rows = [...rows, ...Array.from({ length: Math.min(2, 10 - rows.length) }, () => ({}))];
  return page("Комплекты документов", `${staffNavigation(account)}<div class="page-heading"><h1>Комплекты документов</h1>
<p class="muted">Изменения применяются к новым маршрутам этой категории.</p></div>
<div class="stack"><nav class="section-links" aria-label="Категории персонала">${Object.entries(routes.labels).map(([key, label]) => `<a href="/staff/templates/?category=${key}"${key === category ? ' aria-current="page"' : ""}>${html(label)}</a>`).join("")}</nav>
<form method="post" action="/staff/templates/?category=${category}" class="panel form-panel stack">
<h2>${html(routes.labels[category])}</h2>${errorMessage(message)}${url.searchParams.has("saved") ? '<p class="status status-done" role="status">Изменения сохранены</p>' : ""}
${rows.map((item, index) => `<fieldset class="file-slot stack"><legend>Позиция ${index + 1}</legend>
<div class="field"><label for="label_${index}">Название документа</label><input id="label_${index}" name="label_${index}" maxlength="160" value="${html(item.label)}"></div>
<div class="field"><label for="link_${index}">Официальная ссылка</label><input type="url" id="link_${index}" name="link_${index}" maxlength="500" value="${html(item.url)}"></div>
<label class="check-option"><input type="checkbox" name="required_${index}" value="yes"${item.required ? " checked" : ""}>Обязательный документ</label></fieldset>`).join("")}
<div><button class="button button-primary">Сохранить комплект</button></div></form></div>`, { account, layout: "narrow", status: message ? 400 : 200 });
}

async function workflowHandle(request, env, url) {
  const path = url.pathname;
  const routeMatch = /^\/staff\/route\/([0-9a-f-]{36})\/(?:(export|reset|schedule|details|archive)\/)?$/.exec(path);
  const taskMatch = /^\/workflow\/([0-9a-f-]{36})\/(\d{1,2})\/(?:(upload|submit|return|approve|complete|navigate|contract-ready|reopen|employee-report|card-ready)\/)?$/.exec(path);
  const fileMatch = /^\/workflow-file\/(\d+)\/$/.exec(path);
  const setup = ["/staff/duties/", "/staff/directory/", "/staff/templates/", "/staff/categories/"];
  const basic = [...setup, "/demo-admin/", "/duties/", "/employee/history/", "/employee/steps/"].includes(path);
  if (!(routeMatch || taskMatch || fileMatch || basic)) return null;
  if (!["GET", "POST"].includes(request.method)) return problem("Действие недоступно", "Откройте приложение, чтобы продолжить.", 405);
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) {
    return problem("Запрос отклонён", "Откройте страницу приложения и повторите действие.", 403);
  }
  const account = await sessionFor(env.DB, request);
  if (!account) return redirect("/sign-in/");
  if (account.must_change) return redirect("/employee/password/");
  if (path.startsWith("/staff/") && !(setup.includes(path) ? canConfigure(account) : staffOnly(account))) return problem("Нет доступа", "Эта страница для кадровика УКО.", 403, account);
  if (path === "/demo-admin/" && account.duty === "admin" && request.method === "GET") return adminPage(account);
  if (path === "/staff/categories/") return categoriesPage(request, env, account, url);
  if (path === "/staff/duties/") return dutyManagement(request, env, account, url.origin);
  if (path === "/staff/directory/") return directoryPage(request, env, account, url);
  if (path === "/staff/templates/") return templatesPage(request, env, account, url);
  if (path === "/duties/" && request.method === "GET" && Object.hasOwn(staffDuties, account.duty)) return dutyPage(env, account);
  if (path === "/employee/steps/" && request.method === "GET" && account.role === "employee") return employeeResume(env.DB, account);
  if (path === "/employee/history/" && request.method === "GET" && account.role === "employee") {
    return page("История маршрута", `${employeeNavigation("/employee/history/")}<a class="back" href="/employee/checklist/">К чек-листу</a><div class="page-heading"><h1>История маршрута</h1></div>
<section class="panel form-panel">${eventList(await eventsFor(env.DB, account.id), true)}</section>`, { account });
  }
  if (fileMatch && request.method === "GET") return loadFile(request, env, account, Number(fileMatch[1]));
  if (routeMatch || taskMatch) {
    const match = routeMatch || taskMatch;
    const employee = await employeeFor(env.DB, account, match[1]);
    if (!employee) return problem("Маршрут недоступен", "Проверьте ссылку и права доступа.", 404, account);
    if (routeMatch) {
      if (!match[2] && request.method === "GET") return staffRoute(env, account, employee);
      if (match[2] === "archive" && request.method === "POST") {
        const archive = new URLSearchParams({ view: "archive", archived: employee.id });
        return archiveEmployeeRoute(env.DB, account, employee, `/staff/?${archive}`);
      }
      if (match[2] === "export" && request.method === "POST") return staffExport(env, account, employee);
      if (match[2] === "reset" && request.method === "POST") return resetEmployee(env, account, employee, url.origin);
      if (match[2] === "details" && request.method === "POST") return updateEmployeeDetails(request, env, account, employee);
      if (match[2] === "schedule" && request.method === "POST") {
        const dates = await readForm(request);
        const start = dates?.get("start_date") ?? "";
        const due = dates?.get("due_date") ?? "";
        if (!dates || [start, due].some(date => date && !validDay(date))) {
          return problem("Проверьте даты", "Укажите даты в карточке сотрудника.", 400, account);
        }
        await env.DB.prepare("UPDATE accounts SET start_date = ?, due_date = ? WHERE id = ? AND issued_by = ?")
          .bind(start, due, employee.id, account.id).run();
        return redirect(`/staff/route/${employee.id}/`);
      }
    }
    if (taskMatch && taskAllowed(account, Number(match[2]))) {
      return taskEndpoint(request, env, account, employee, Number(match[2]), match[3]);
    }
  }
  return problem("Нет доступа", "Эта страница недоступна для вашей роли.", 403, account);
}

async function categoryLabels(db, owner) {
  const { results } = await db.prepare("SELECT category, label FROM category_labels WHERE owner_id = ?").bind(owner).all();
  const labels = { ...routes.labels, ...Object.fromEntries(results.map(item => [item.category, item.label])) };
  // Retain legacy route IDs and file sets, but expose a single NPR category.
  for (const key of ["faculty", "research", "teacher"]) labels[key] = routes.labels[key];
  return labels;
}

function adminPage(account) {
  return page("Администрирование", `${staffNavigation(account)}<div class="page-heading"><h1>Администрирование</h1>
<p class="muted">Управление справочниками, правилами комплектования и доступом ответственных.</p></div>
<div class="demo-grid">
<section class="panel form-panel"><h2>Маршрут и документы</h2><ul class="staff-tasks">
<li><a href="/staff/categories/">Названия категорий и оснований приёма</a></li>
<li><a href="/staff/templates/">Бланки и обязательные позиции по категориям</a></li>
<li><a href="/staff/directory/">Контакты, адреса, графики и инструкции по этапам</a></li></ul></section>
<section class="panel form-panel"><h2>Доступ подразделений</h2><p>Создайте учётную запись ответственного. В его кабинете будут только задачи его подразделения.</p>
<a class="button button-outline" href="/staff/duties/">Ответственные</a></section></div>`, { account });
}

async function categoriesPage(request, env, account, url) {
  const owner = settingsOwner(account);
  const labels = await categoryLabels(env.DB, owner);
  let error;
  if (request.method === "POST") {
    const form = await readForm(request, 16384);
    if (!form) return problem("Данные недоступны", "Повторите сохранение категорий.", 400, account);
    const entries = Object.keys(routes.labels).map(category => [category, (form.get(category) ?? "").trim()]);
    if (entries.some(([, label]) => !label || label.length > 150)) error = "Заполните все названия. Максимум — 150 символов.";
    else {
      await env.DB.batch(entries.map(([category, label]) => env.DB.prepare(`INSERT INTO category_labels VALUES (?, ?, ?)
        ON CONFLICT(owner_id, category) DO UPDATE SET label = excluded.label`).bind(owner, category, label)));
      return redirect("/staff/categories/?saved=1");
    }
  }
  return page("Категории приёма", `${staffNavigation(account)}<div class="page-heading"><h1>Категории и основания приёма</h1>
<p class="muted">Названия видны при создании сотрудника и в его чек-листе.</p></div>
<form action="/staff/categories/" method="post" class="panel form-panel stack">${errorMessage(error)}
${url.searchParams.has("saved") ? '<p class="status status-done" role="status">Изменения сохранены</p>' : ""}
${Object.entries(routes.labels).map(([category, original]) => field(category, html(original), { value: labels[category] })).join("")}
<div><button class="button button-primary">Сохранить</button></div></form>`, { account, layout: "narrow", status: error ? 400 : 200 });
}

const militaryRequired = employee => employee.military_required ?? (employee.sex === "M" ? 1 : employee.sex === "F" ? 0 : null);

function visibleMilitaryTask(employee, task) {
  if (task.position !== 2 || militaryRequired(employee) === 1) return task;
  return { ...task, status: militaryRequired(employee) === 0 ? "skipped" : "waiting" };
}

const demoCookie = "__Host-pps-demo";
const demoDays = 7;

function demoToken(request) {
  return (request.headers.get("Cookie") ?? "").match(/(?:^|;\s*)__Host-pps-demo=([a-f0-9]{64})(?:;|$)/)?.[1];
}

async function currentDemo(env, request) {
  const token = demoToken(request);
  return token ? env.DB.prepare("SELECT * FROM demo_workspaces WHERE token_hash = ? AND (expires_at > ? OR ?=1)")
    .bind(await digest(token), Date.now(), env.browserDemo ? 1 : 0).first() : null;
}

function demoCookieHeader(token) {
  return `${demoCookie}=${token}; Path=/; Max-Age=${demoDays * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

function demoRedirect(location, session, token) {
  const headers = new Headers({ ...sharedHeaders, Location: location });
  headers.append("Set-Cookie", session);
  if (token) headers.append("Set-Cookie", demoCookieHeader(token));
  return new Response(null, { status: 303, headers });
}

function demoAccount(db, id, fields) {
  const [role, duty, name, department, category, supervisor, sex = ""] = fields;
  return db.prepare(`INSERT INTO accounts
    (id, username, password_hash, role, duty, full_name, department, route_type, issued_by, created_at, start_date, sex, military_required, position_title, competition)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
    .bind(id, `demo-${id}`, "!demo", role, duty, name, department, category, supervisor, Date.now(), role === "employee" ? shiftDay(moscowDay(), name === demoProfiles[1].name ? -2 : 7) : "", sex,
      role === "employee" ? Number(sex === "M") : null, category === "faculty" ? "Преподаватель" : "", 0);
}

function demoRoute(db, id, category, sex) {
  return [...routes.tasks[category], localRulesTask].map(task => db.prepare(`INSERT INTO onboarding_tasks
    (employee_id, position, title, description, status, resources) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, position) DO NOTHING`)
    .bind(id, task.position, task.title, task.description, task.code === "military" && sex === "F" ? "skipped" : task.status, JSON.stringify(task.resources)));
}

const demoEmployeeEntries = {
  "employee-female": { profile: "facultyExtra", label: "Ольга Захарова · преподаватель" },
  employee: { profile: "employee", label: "Андрей Волков · преподаватель" },
};

function loginPage(message, status = 200, username = "", headers, browserDemo = false) {
  const employeeOptions = Object.fromEntries(Object.entries(demoEmployeeEntries).map(([role, entry]) => [role, entry.label]));
  const dutyOptions = Object.fromEntries(Object.entries(staffDuties)
    .filter(([role]) => !demoRecordedDuties.has(role)).map(([role, [label]]) => {
      const profile = demoProfiles.find(item => item.role === role);
      return [role, profile ? profile.name + " · " + label : label];
    }));
  return page("Вход", `<header class="page-heading"><h1>Онбординг профессорско-преподавательского состава</h1>
<p class="muted">Финансовый университет при Правительстве РФ</p></header>
<div class="stack">
<section class="panel form-panel" aria-labelledby="login-title">
<h2 id="login-title">${browserDemo ? "Вход в кабинет УКО" : "Вход в кабинет"}</h2>
<form action="/sign-in/" method="post" class="stack">${errorMessage(message)}
${field("username", "Логин из приглашения", { autocomplete: "username", max: 64, value: username, hint: browserDemo ? browserDemoUko.username : "" })}
${field("password", "Пароль", { type: "password", autocomplete: "current-password", max: 128, hint: browserDemo ? browserDemoUko.password : "" })}
<button class="button button-primary">Войти</button></form></section>
${browserDemo ? `<section id="quick-login" class="panel form-panel stack" aria-labelledby="quick-login-title">
<h2 id="quick-login-title">Вход без пароля</h2>
<div class="actions">
<form method="post" action="/demo/enter/">
<button class="button button-outline" name="role" value="hr">УКО</button></form>
<button type="button" class="button button-outline" aria-controls="quick-employee" aria-expanded="false">НПР</button>
<button type="button" class="button button-outline" aria-controls="quick-instructor" aria-expanded="false">Инструкторы</button>
</div>
<form id="quick-employee" method="post" action="/demo/enter/" hidden>
<div class="stack"><div class="field"><label for="demo-employee">Сотрудник НПР</label>
<select id="demo-employee" name="role" required>${options(employeeOptions, "Выберите сотрудника", "")}</select></div>
<div><button class="button button-primary">Войти в НПР</button></div></div></form>
<form id="quick-instructor" method="post" action="/demo/enter/" hidden>
<div class="stack"><div class="field"><label for="demo-duty">Направление инструктажа</label>
<select id="demo-duty" name="role" required>${options(dutyOptions, "Выберите направление", "")}</select></div>
<div><button class="button button-primary">Войти как инструктор</button></div></div></form>
</section>` : ""}
</div>`, { layout: "narrow", status, headers });
}

async function selectCabinetSession(env,request,workspace,role,token){
 const db=env.DB; const profiles=await prepareDemoProfiles(env,workspace);
 const profile = Object.hasOwn(demoEmployeeEntries, role) ? demoEmployeeEntries[role].profile : null;
 let targetId = role === "hr" ? workspace.owner_id : profiles.find(item => item.role === profile)?.id;
 if(!targetId){
  let target=await db.prepare("SELECT id FROM accounts WHERE issued_by=? AND duty=? LIMIT 1").bind(workspace.owner_id,role).first();
  if(!target){const id=crypto.randomUUID();await demoAccount(db,id,["hr",role,staffDuties[role][0],staffDuties[role][0],"",workspace.owner_id]).run();target={id};}
  targetId=target.id;
 }
 const target=await db.prepare("SELECT * FROM accounts WHERE id=?").bind(targetId).first();
 const old=readToken(request);
 return demoRedirect(landing(target),await startSession(db,target,old?await digest(old):null),token);
}

async function startDemo(env, request, { employee = false, entryRole = "" } = {}) {
  const db = env.DB;
  const account = await sessionFor(db, request);
  if (account?.role === "employee" && !entryRole) return demoEmployeeOnly(account);
  let workspace = await currentDemo(env, request);
  let token;
  if (env.browserDemo && workspace && workspace.expires_at <= Date.now()) {
    await db.prepare("UPDATE demo_workspaces SET expires_at=? WHERE owner_id=?")
      .bind(Date.now() + demoDays * 86400000, workspace.owner_id).run();
    token = demoToken(request);
  }
  if (!workspace) {
    if (!(await checkLoginRate(db, request))) return problem("Попробуйте чуть позже", "Слишком много попыток запуска демонстрации.", 429);
    token = randomHex(32);
    const owner = crypto.randomUUID();
    const example = crypto.randomUUID();
    const second = crypto.randomUUID();
    const roleEntries = [["admin", ["Администратор", 0]], ...Object.entries(staffDuties).filter(([role]) => !demoRecordedDuties.has(role))];
    const seed = [
      demoAccount(db, owner, ["hr", "", "Мария Соколова", "УКО", "", null]),
      demoAccount(db, example, ["employee", "", demoProfiles[0].name, "Кафедра экономики", "faculty", owner, "M"]),
      demoAccount(db, second, ["employee", "", demoProfiles[1].name, "Научное подразделение", "research", owner, "M"]),
      db.prepare("INSERT INTO demo_workspaces (owner_id, token_hash, example_id, second_id, expires_at, seed_progress, preset_version) VALUES (?, ?, ?, ?, ?, ?, 1)")
        .bind(owner, await digest(token), example, second, Date.now() + demoDays * 86400000, 1),
      ...roleEntries.map(([role, [title]]) => demoAccount(db, crypto.randomUUID(), ["hr", role, title, title, "", owner])),
      ...demoRoute(db, example, "faculty", "M"),
      ...demoRoute(db, second, "research", "M"),
    ];
    await db.batch(seed);
    workspace = { owner_id: owner, example_id: example, second_id: second, seed_progress: 1, preset_version: 1 };
  }
  if(entryRole) return selectCabinetSession(env,request,workspace,entryRole,token);
  const profiles = await prepareDemoProfiles(env, workspace);
  const targetId = employee
    ? profiles.find(profile => profile.role === "teacher").id
    : workspace.owner_id;
  const previous = readToken(request);
  const session = await startSession(db, { id: targetId, session_version: 0 }, previous ? await digest(previous) : null);
  return demoRedirect(employee ? "/employee/checklist/" : "/staff/", session, token);
}

const demoProfiles = [
  { role: "employee", name: "Волков Андрей Сергеевич", category: "faculty", title: "Профессорско-преподавательский состав", department: "Кафедра экономики", sex: "M" },
  { role: "researcher", name: "Морозов Павел Викторович", category: "research", title: "Профессорско-преподавательский состав", department: "Научное подразделение", sex: "M" },
  { role: "office", name: "Белова Ирина Олеговна", category: "admin", title: "Административно-управленческий персонал", department: "Административное подразделение", sex: "F" },
  { role: "teacher", name: "Смирнова Елена Андреевна", category: "teacher", title: "Педагог (колледжа или лицея)", department: "Колледж", sex: "F" },
  { role: "support", name: "Кузнецова Анна Игоревна", category: "support", title: "Вспомогательный персонал", department: "Отдел сопровождения", sex: "F" },
  { role: "facultyExtra", name: "Захарова Ольга Михайловна", category: "faculty", title: "Профессорско-преподавательский состав", department: "Кафедра управления", sex: "F" },
  { role: "facilities", name: "Орлов Дмитрий Алексеевич", category: "facilities", title: "Административно-хозяйственный состав", department: "Хозяйственная служба", sex: "M" },
];

const demoCompletedDuties = {
  employee: ["medical"],
  researcher: ["medical"],
  office: ["medical", "safety", "fire", "info", "civil", 14, 8, 9, 10],
};

const demoRoles = {
  hr: "УКО",
  ...Object.fromEntries(demoProfiles.map(profile => [profile.role, profile.title])),
  admin: "Администратор",
  ...Object.fromEntries(Object.entries(staffDuties).filter(([role]) => !demoRecordedDuties.has(role)).map(([key, [title]]) => [key, title])),
};

function quickEmployeeForm(buttonStyle = "button-primary") {
  return `<form action="/demo/start/" method="post">
<button class="button ${buttonStyle}">Попробовать без пароля</button></form>`;
}

function demoEmployeeOnly(account) {
  return problem("Кабинет сотрудника", "Чтобы открыть кабинет кадровика или подразделения, выйдите из кабинета сотрудника и войдите под учётной записью команды.", 403, account);
}

function demoEmployeeRole(account) {
  return demoProfiles.find(profile => profile.category === account.route_type)?.title ?? "Сотрудник";
}

async function demoProfileId(workspace, profile) {
  if (profile.role === "employee") return workspace.example_id;
  if (profile.role === "researcher") return workspace.second_id;
  const key = (await digest(profile.role + ":" + workspace.owner_id)).slice(0, 32);
  return [key.slice(0, 8), key.slice(8, 12), key.slice(12, 16), key.slice(16, 20), key.slice(20)].join("-");
}

async function seedBelovaCompletion(db, workspace) {
  if (!workspace || workspace.preset_version >= 2) return;
  const id = await demoProfileId(workspace, { role: "office" });
  const employee = await db.prepare("SELECT * FROM accounts WHERE id=? AND issued_by=? AND role='employee'")
    .bind(id, workspace.owner_id).first();
  if (!employee) return;

  const { results } = await employeeTaskQuery(db, id).all();
  const remaining = employee.archived_at ? []
    : results.filter(task => !finalStatus(visibleMilitaryTask(employee, task).status));
  const now = Date.now();
  const changes = remaining.flatMap(task => [
    db.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, note, occurred_at, from_status, to_status)
      VALUES (?, ?, ?, 'done', 'Отметка при заполнении примера', ?, ?, 'done')`)
      .bind(id, task.position, workspace.owner_id, now, task.status),
    db.prepare(`UPDATE onboarding_tasks SET status='done', revision=revision+1,
      employee_reported=CASE WHEN position IN (11,12) THEN 1 ELSE employee_reported END,
      card_ready=CASE WHEN position=11 THEN 1 ELSE card_ready END WHERE employee_id=? AND position=?`)
      .bind(id, task.position),
  ]);
  if (remaining.some(task => task.position === 10)) {
    changes.push(db.prepare(`INSERT INTO onboarding_details(employee_id,work_login,work_password) VALUES (?,?,?)
      ON CONFLICT(employee_id) DO UPDATE SET
        work_login=COALESCE(NULLIF(work_login,''),excluded.work_login),
        work_password=COALESCE(NULLIF(work_password,''),excluded.work_password)`)
      .bind(id, "demo-" + employee.username.slice(-10), randomHex(8)));
  }
  await db.batch([...changes, db.prepare("UPDATE demo_workspaces SET preset_version=2 WHERE owner_id=?")
    .bind(workspace.owner_id)]);
}

async function prepareDemoProfiles(env, workspace) {
  const db = env.DB;
  const owner = workspace.owner_id;
  const dutyRows = workspace.seed_progress
    ? (await db.prepare("SELECT id, duty FROM accounts WHERE issued_by=? AND role='hr'").bind(owner).all()).results
    : [];
  const actors = new Map(dutyRows.map(actor => [actor.duty, actor]));
  const hr = { id: owner };
  const legacyNames = ["Андрей Волков", "Павел Морозов", "Ирина Белова"];
  const profiles = [];
  for (const [index, profile] of demoProfiles.entries()) {
    const id = await demoProfileId(workspace, profile);
    let employee = await db.prepare("SELECT * FROM accounts WHERE id=?").bind(id).first();
    if (!employee) {
      await db.batch([
        demoAccount(db, id, ["employee", "", profile.name, profile.department, profile.category, owner, profile.sex]),
        ...demoRoute(db, id, profile.category, profile.sex),
      ]);
    } else if (employee.full_name === legacyNames[index] || !employee.sex) {
      await db.prepare("UPDATE accounts SET full_name=CASE WHEN full_name=? THEN ? ELSE full_name END, sex=CASE WHEN sex='' THEN ? ELSE sex END WHERE id=?")
        .bind(legacyNames[index] ?? "", profile.name, profile.sex, id).run();
    }
    employee = await db.prepare("SELECT * FROM accounts WHERE id=?").bind(id).first();
    const sample = await detailsFor(db, id);
    if (!sample.phone || !sample.email || !sample.passport_series || !sample.passport_number) {
      const suffix = String(index + 1);
      await db.prepare(`INSERT INTO onboarding_details(employee_id,passport_series,passport_number,email,phone,education)
        VALUES (?,?,?,?,?,?)
        ON CONFLICT(employee_id) DO UPDATE SET
          passport_series=COALESCE(NULLIF(passport_series,''),excluded.passport_series),
          passport_number=COALESCE(NULLIF(passport_number,''),excluded.passport_number),
          email=COALESCE(NULLIF(email,''),excluded.email), phone=COALESCE(NULLIF(phone,''),excluded.phone),
          education=COALESCE(NULLIF(education,''),excluded.education)`)
        .bind(id, "0000", suffix.padStart(6,"0"), `employee${suffix}@example.test`, `+7 (000) 000-00-0${suffix}`, "Высшее").run();
    }
    const preset = actors.size && demoCompletedDuties[profile.role];
    const untouched = preset && !employee.wizard_position && !(await db.prepare(`SELECT employee_id FROM workflow_events WHERE employee_id=?
      UNION ALL SELECT employee_id FROM file_versions WHERE employee_id=? LIMIT 1`).bind(id, id).first());
    if (untouched) {
      const task = await taskFor(db, id, 1);
      if (task.status === "ready") {
        await changeTask(db, employee, employee, await taskFor(db, id, 1), "submit", "review");
        await changeTask(db, hr, employee, await taskFor(db, id, 1), "approve", "done");
        for (const step of preset) {
          const [actor, position] = Number.isInteger(step) ? [hr, step] : [demoRecordedDuties.has(step) ? hr : actors.get(step), staffDuties[step][1]];
          const task = await taskFor(db, id, position);
          if (actor && task.status === "ready") await changeTask(db, actor, employee, task, "done", "done", "Отметка при заполнении примера");
        }
      }
    }
    profiles.push({ ...profile, id, name: employee.full_name, sex: employee.sex });
  }
  if (env.browserDemo) await seedBelovaCompletion(db, workspace);
  return profiles;
}

async function demoHandle(request, env, url) {
  const path = url.pathname;
  if (path === "/demo/enter/") {
    if (request.method !== "POST" || request.headers.get("Origin") !== url.origin) {
      return problem("Запрос отклонён", "Откройте главную страницу.", 403);
    }
    if (await sessionFor(env.DB, request)) return problem("Вы уже вошли", "Выйдите из кабинета, чтобы выбрать другой профиль.", 403);
    const role = (await readForm(request))?.get("role");
    const duty = Object.hasOwn(staffDuties, role) && !demoRecordedDuties.has(role);
    if (role !== "hr" && !Object.hasOwn(demoEmployeeEntries, role) && !duty) return redirect("/demo/");
    return startDemo(env, request, { entryRole: role });
  }
  if (path === "/staff/demo-routes/" && request.method === "GET") return redirect("/staff/");
  if (!["/demo/", "/demo/start/"].includes(path)) return null;
  const method = path === "/demo/start/" ? "POST" : "GET";
  if (request.method !== method) return problem("Действие недоступно", "Откройте страницу входа.", 405);
  if (path === "/demo/") return redirect("/sign-in/");

  const account = await sessionFor(env.DB, request);
  if (request.headers.get("Origin") !== url.origin) {
    return problem("Запрос отклонён", "Повторите действие со страницы входа.", 403);
  }
  if (account?.role === "employee") return demoEmployeeOnly(account);
  if (account) return redirect(landing(account));
  return startDemo(env, request, { employee: true });
}

const preparation = { id: "preparation", title: "Документы", positions: [1] };
const paperwork = { id: "paperwork", title: "Кадровое оформление", positions: [14, 8, 9] };
const startWork = { id: "workspace", title: "Начало работы", positions: [10, 11, 12] };
const readiness = (title, positions) => ({ id: "readiness", title, positions });

function phaseDefinitions(category) {
  if (category === "research") return [
    preparation, readiness("Подготовка к работе", [3, 6, 4, 5, 7, 2]), paperwork, startWork,
  ];
  if (["admin", "support", "facilities"].includes(category)) return [
    preparation, paperwork, readiness("Инструктажи и допуски", [4, 5, 6, 7, 3, 2]),
    { ...startWork, positions: [11, 10, 12] },
  ];
  return [preparation, readiness("Медосмотр и инструктажи", [2, 3, 4, 5, 6, 7]), paperwork, startWork];
}

function employeePhases(category, tasks) {
  const phaseTasks = new Map(tasks.map(task => [task.position, task]));
  return phaseDefinitions(category).map(phase => ({
    ...phase, tasks: phase.positions.map(position => phaseTasks.get(position)).filter(Boolean),
  }));
}

function orderedEmployeeTasks(account, tasks) {
  return employeePhases(account.route_type, tasks.filter(task => militaryRequired(account) !== 0 || task.position !== 2)).flatMap(phase => phase.tasks);
}

function resumeTask(account, ordered) {
  const relevant = ordered.filter(task => task.status !== "skipped");
  return relevant.find(task => task.position === account.wizard_position)
    ?? relevant.find(task => task.status === "returned")
    ?? relevant.find(task => ["ready", "review"].includes(task.status))
    ?? relevant[0];
}

function employeeTaskQuery(db, id) {
  return db.prepare(`SELECT *, ${taskClockSql} AS clock_started_at FROM onboarding_tasks WHERE employee_id = ? ORDER BY position`).bind(id);
}

async function employeeResume(db, account) {
  const { results } = await employeeTaskQuery(db, account.id).all();
  const task = resumeTask(account, orderedEmployeeTasks(account, results.map(item => visibleMilitaryTask(account, item))));
  return redirect(task ? taskUrl(account, task.position) : "/employee/checklist/");
}

function adjacentTask(ordered, position, direction) {
  const index = ordered.findIndex(task => task.position === position);
  const candidates = direction === "back" ? ordered.slice(0, index).reverse() : ordered.slice(index + 1);
  return candidates.find(task => task.status !== "skipped");
}

async function moveEmployeeStep(db, account, task, request) {
  const direction = (await readForm(request))?.get("direction");
  if (!["back", "next"].includes(direction)) {
    return problem("Не удалось перейти", "Откройте этап и выберите направление ещё раз.", 400, account);
  }
  const { results } = await employeeTaskQuery(db, account.id).all();
  const adjacent = adjacentTask(orderedEmployeeTasks(account, results.map(item => visibleMilitaryTask(account, item))), task.position, direction);
  await db.prepare("UPDATE accounts SET wizard_position = ? WHERE id = ?")
    .bind(adjacent?.position ?? task.position, account.id).run();
  return redirect(adjacent ? taskUrl(account, adjacent.position) : "/employee/checklist/");
}

function wizardLayout(account, task, tasks) {
  const ordered = orderedEmployeeTasks(account, tasks);
  const applicable = ordered.filter(item => item.status !== "skipped");
  const index = applicable.findIndex(item => item.position === task.position);
  const phase = phaseDefinitions(account.route_type).find(item => item.positions.includes(task.position));
  const { count, done, percent } = routeProgress(tasks, account.demo_access);
  const positionLabel = index === -1 ? "Этап не требуется" : `Этап ${index + 1} из ${applicable.length}`;
  const hasNext = adjacentTask(ordered, task.position, "next");
  const hasPrevious = adjacentTask(ordered, task.position, "back");
  return {
    header: `<section class="wizard-progress panel" aria-label="Прогресс пошагового оформления">
<div class="wizard-progress-top"><div><p class="eyebrow">${html(phase?.title)}</p><strong>${positionLabel}</strong></div>
<a href="/employee/checklist/">Общий обзор</a></div>
<progress max="100" value="${percent}" aria-label="Прогресс оформления ${percent}%"></progress><p class="muted">${done} из ${count} обязательных этапов выполнено</p></section>`,
    footer: `<footer class="wizard-footer"><p class="muted">${hasNext ? (binaryProcedure(task.position) ? "Переход сохраняет позицию." : "Переход сохраняет позицию. Выполнение подтверждает кадровик или ответственный за этап.") : "Дальше — общий обзор с прогрессом по всем задачам."}</p>
<form action="${taskUrl(account, task.position)}navigate/" method="post" class="wizard-actions">
<button class="button button-outline" name="direction" value="back"${hasPrevious ? "" : ' aria-label="Назад к общему обзору"'}>Назад</button>
<button class="button button-primary" name="direction" value="next"${hasNext ? "" : ' aria-label="Продолжить к общему обзору"'}>${task.position === 1 && hasNext && canEdit(task.status) ? "Следующий этап (без отправки)" : "Продолжить"}</button>
</form></footer>`,
  };
}

function routeProgress(tasks, demo = false) {
  const applicable = tasks.filter(task => task.status !== "skipped");
  const completed = applicable.filter(task => task.status === "done");
  const count = applicable.length;
  const done = completed.length;
  if (!demo || !count || !done || done === count) {
    return { count, done, percent: count ? Math.round(done / count * 100) : 0 };
  }
  const fixedSteps = new Set([1, 3, 11, 12]);
  const fixedCount = applicable.filter(task => fixedSteps.has(task.position)).length;
  const fixedDone = completed.filter(task => fixedSteps.has(task.position)).length;
  const otherWeight = (100 - 10 * fixedCount) / Math.max(1, count - fixedCount);
  return { count, done, percent: Math.round(fixedDone * 10 + (done - fixedDone) * otherWeight) };
}

function employeeNavigation(path) {
  const links = [
    ["/employee/checklist/", "Мой чек-лист"], ["/employee/progress/", "Мой прогресс"],
  ];
  return `<nav class="employee-nav" aria-label="Кабинет сотрудника">${links.map(([href, label]) =>
    `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
}

function businessDay(value) {
  return value ? value.split("-").reverse().join(".") : "";
}

function moscowDay(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" }).format(date);
}

function employeeWelcome(account, tasks, locations) {
  const progress = routeProgress(tasks, account.demo_access);
  const documents = tasks.find(task => task.position === 1);
  const location = locations[1];
  const before = !account.start_date || account.start_date > moscowDay();
  const heading = progress.count && progress.done === progress.count ? "Оформление завершено" : "Добро пожаловать!";
  const next = documents && ["ready", "returned"].includes(documents.status) ? taskUrl(account, 1) : "/employee/checklist/";
  return page("Первый день", `${employeeNavigation("/employee/welcome/")}
<section class="welcome-hero"><div><p class="kicker">${before ? "Подготовка к первому дню" : "Первый день и оформление"}</p><h1>${heading}</h1>
<p>${html(account.full_name)}, здесь твой персональный план оформления в Финансовом университете.</p>
<div class="actions"><a class="button button-primary" href="${next}">${next === "/employee/checklist/" ? "Открыть чек-лист" : documents.status === "returned" ? "Исправить документы" : "Подготовить документы"}</a>
${next !== "/employee/checklist/" ? '<a href="/employee/checklist/" class="button button-outline">Весь маршрут</a>' : ""}</div></div>
</section>
<div class="prep-grid">
<section class="panel form-panel"><h2>До выхода на работу</h2><ul class="prep-list">
<li><strong>Собери комплект</strong><span>В чек-листе есть нужные бланки, обязательные позиции и загрузка файлов.</span></li>
<li><strong>Следи за проверкой</strong><span>УКО согласует комплект или укажет, какие документы нужно исправить.</span></li>
<li><strong>Посмотри контакты</strong><span>После согласования появятся доступные задачи. В каждой карточке указан ответственный.</span></li></ul></section>
<section class="panel form-panel"><h2>Куда обратиться</h2>${locationInfo(1, location)}
<p><a href="/employee/checklist/">Посмотреть этапы и ответственных</a></p></section></div>`, { account });
}

function taskSummary(account, task, locations, current, routeTasks) {
  const assets = JSON.parse(task.resources);
  const detail = locations[task.position];
  const deadline = stageDue(account, task);
  return `<li class="task-row${task === current ? " task-current" : ""}" data-position="${task.position}">
<span class="task-mark task-mark-${html(task.status)}" aria-hidden="true">${task.status === "done" ? "✓" : task.status === "returned" ? "!" : ""}</span>
<div class="task-body"><h3><a href="${taskUrl(account, task.position)}">${html(task.title)}</a></h3>
<p class="task-owner">${html(stageActor(task))}${deadline && !finalStatus(task.status) && task.status !== "waiting" ? " · " + deadlineBadge(deadline) : ""}${detail?.address && task.status !== "skipped" ? " · " + html(detail.address) : ""}</p>
${task.status === "waiting" ? `<p class="muted">Откроется после: ${html(blockedTaskNames(account, task.position, routeTasks).join(", ") || "подтверждения предыдущего этапа")}.</p>` : ""}
${task === current ? `<p>${html(taskDescription(task))}</p>` : ""}
${assets.length && task === current ? `<details class="task-resources"><summary>Бланки и ссылки</summary><ul class="resource-list">${assets.map(asset => `<li><a href="${html(asset.url)}">${html(asset.label)}</a></li>`).join("")}</ul></details>` : ""}
</div><div class="task-status"><span class="status status-${html(task.status)}">${html(taskStatusLabel(task))}</span></div></li>`;
}

function archiveCompletedRoute(db, id) {
  return db.prepare(`UPDATE accounts SET archived_at = ?
    WHERE id = ? AND archived_at IS NULL 
      AND EXISTS (SELECT 1 FROM onboarding_tasks WHERE employee_id = accounts.id
        AND status = 'done' AND (position <> 2 OR accounts.military_required=1))
      AND NOT EXISTS (SELECT 1 FROM onboarding_tasks WHERE employee_id = accounts.id
        AND (position <> 2 OR accounts.military_required IS NOT 0)
        AND (status NOT IN ('done', 'skipped') OR (position = 2 AND accounts.military_required IS NOT 1)))`)
    .bind(Date.now(), id);
}

async function archiveEmployeeRoute(db, account, employee, returnPath) {
  if (employee.archived_at) return redirect(returnPath);
  const { meta } = await archiveCompletedRoute(db, employee.id).run();
  const archived = meta.changes || (await db.prepare("SELECT archived_at FROM accounts WHERE id=?")
    .bind(employee.id).first())?.archived_at;
  return archived ? redirect(returnPath) :
    problem("Маршрут ещё не завершён", "Перенести его в архив можно после выполнения всех обязательных этапов.", 409, account);
}

function checklistPage(account, tasks, locations) {
  const phases = employeePhases(account.route_type, tasks).filter(phase => phase.tasks.some(task => task.status !== "skipped"));
  const next = nextStage(account, tasks);
  const current = next?.task;
  const { count, done, percent, finished } = routeSummary(tasks, account, account.demo_access);
  const actionable = current && ["ready", "returned"].includes(current.status);
  const label = current?.status === "returned" ? "Исправить документы" : current?.position === 1 && actionable
    ? "Загрузить документы" : "Перейти к этапу";
  const completed = `<h2>Оформление завершено</h2><p>Все обязательные этапы выполнены. Свяжитесь с кафедрой, чтобы уточнить расписание и задачи первого дня.</p>
<p><a href="/department/">Встречи с кафедрой</a> · <a href="/employee/resources/">Контакты</a></p>
${account.archived_at ? '<p class="status status-done">Карточка в архиве УКО</p>' :
  buttonForm("/employee/archive/", "Перенести в архив", undefined, "", true)}`;
  return page("Мой путь оформления", `
<div class="page-heading pps-welcome"><h1>Мой путь оформления</h1>
<p>${html(account.full_name)} · ${html(account.department)}${account.position_title ? " · " + html(account.position_title) : ""}</p>
${account.start_date ? `<p>Дата выхода <strong>${businessDay(account.start_date)}</strong>${account.competition ? " · Конкурс пройден" : ""}</p>` : ""}</div>
<div class="route-overview pps-route"><section id="employee-next" class="panel form-panel next-card">${finished ? completed : current ?
  `<p class="eyebrow">${actionable ? "Следующее действие" : current.status === "review" ? "На проверке УКО" : "Ожидает предыдущих этапов"}</p>
<h2>${html(next.title)}</h2>
<p class="muted">${html(next.actor)}${next.due && current.status !== "waiting" ? " · " + deadlineBadge(next.due) : ""}</p>
${current.position === 1 && actionable ? '<p>После отправки документы проверит УКО.</p>' : ""}
${actionable ? `<a class="button button-primary" href="${taskUrl(account, current.position)}">${label}</a>`
    : `<a href="${taskUrl(account, current.position)}">Посмотреть этап</a>`}` : "<h2>Маршрут пока не назначен</h2>"}</section>
<section id="employee-progress" class="panel form-panel route-progress"><p class="eyebrow">Прогресс оформления</p>
<p class="metric"><strong>${percent}%</strong><span>${done} из ${count} обязательных этапов</span></p>
<progress max="100" value="${percent}" aria-label="Общий прогресс оформления"></progress></section></div>
<div class="actions pps-secondary"><a id="employee-pass" class="button button-outline" href="/pass-request/">Разовый пропуск</a>${cabinetGuide(account, "employee")}</div>
<div class="phase-sections">${phases.map(phase => {
    const summary = routeProgress(phase.tasks);
    return `<details class="panel task-panel phase-panel" id="phase-${phase.id}"${phase.tasks.includes(current) ? " open" : ""}>
<summary class="panel-heading phase-heading"><strong>${html(phase.title)}</strong><span>${summary.done} из ${summary.count} выполнено</span></summary>
<ul class="task-list">${phase.tasks.filter(task => task.status !== "skipped").map(task => taskSummary(account, task, locations, current, tasks)).join("")}</ul></details>`;
  }).join("")}</div>`, { account });
}

const employeeLinks = [
  ["/employee/checklist/", "Мой путь оформления"],
  ["/employee/resources/", "Документы и контакты"], ["/visits/", "Визиты и встречи"],
];
const configuredLinks = [
  ["/staff/duties/", "Ответственные"], ["/staff/directory/", "Справочник"],
  ["/staff/templates/", "Комплекты документов"], ["/staff/categories/", "Категории приёма"],
];
function cabinLinks(account) {
  if (account.role === "employee") return employeeLinks;
  if (staffOnly(account)) return [["/staff/", "Сотрудники"], ["/staff/analytics/", "Аналитика"], ["/visits/", "Визиты и пропуска"], ["/department/", "Кафедры и встречи"], ...configuredLinks];
  if (account.duty === "admin") return [["/demo-admin/", "Администрирование"], ...configuredLinks];
  return [["/duties/", instructorDuties.has(account.duty) ? "Задачи инструктора" : "Задачи подразделения"]];
}

function cabinNavigation(account) {
  return `<details class="cabin-menu" open><summary>Разделы кабинета</summary><nav aria-label="Разделы кабинета">
${[...cabinLinks(account), ["/inbox/", "Уведомления"]].map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}</nav></details>`;
}

function sectionHeader(title, description = "") {
  return `<div class="page-heading"><h1>${html(title)}</h1>${description ? `<p class="muted">${html(description)}</p>` : ""}</div>`;
}

function reportCsv(name, rows) {
  const csv = rows.map(row => row.map(value => {
    const text = String(value ?? "");
    return '"' + (/^\s*[=+\-@\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
  }).join(";")).join("\r\n");
  return new Response("\uFEFF" + csv + "\r\n", { headers: { ...sharedHeaders, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
}

const analyticsStates = {
  all: "Все маршруты", archive: "В архиве", finished: "Ожидают архивации",
  active: "В процессе", pending: "Не начаты", overdue: "Просрочены",
};

const analyticsSeries = {
  created: { label: "Создано", date: employee => employee.created_at },
  completed: { label: "Завершено", date: employee => employee.finished ? employee.completed_at : null },
};

function analyticsBins(period) {
  const dayMs = 86400000;
  const today = Date.parse(moscowDay() + "T00:00:00+03:00");
  const until = today + dayMs;
  const width = period === 7 ? 1 : period === 30 ? 5 : 15;
  return Array.from({ length: Math.ceil(period / width) }, (_, index) => {
    const start = until - (period - index * width) * dayMs;
    const end = Math.min(until, start + width * dayMs);
    const from = moscowDay(new Date(start));
    const to = moscowDay(new Date(end - 1));
    return { start, end, from, day: businessDay(from).slice(0, 5),
      label: from === to ? businessDay(from) : `${businessDay(from)} — ${businessDay(to)}` };
  });
}

function inAnalyticsBin(employee, bin, series) {
  const date = analyticsSeries[series].date(employee);
  return date != null && date >= bin.start && date < bin.end;
}

function analyticsTrend(people, bins, nav, selectedBin, selectedSeries, urlFor) {
  const series = Object.entries(analyticsSeries);
  const counts = bins.map(bin => series.map(([key]) => people.filter(row => inAnalyticsBin(row, bin, key)).length));
  const peak = Math.max(1, ...counts.flat());
  const bar = (count, key, label, bin) => {
    const active = selectedBin === bin && selectedSeries === key;
    const href = urlFor("/staff/analytics/", { series: key, from: bin.from, state: "all" });
    const text = `${label} · ${bin.label} · ${count}`;
    return `<a class="analytics-segment" href="${html(href)}" title="${html(text)}" aria-label="${html(text)}"${active ? ' aria-current="true"' : ""}>
<span aria-hidden="true" class="analytics-bar analytics-${key}" style="--bar-height:${count / peak * 80}%">
<span>${count}</span></span></a>`;
  };
  return `<section class="panel form-panel stack"><div class="panel-heading"><h2>Динамика оформления</h2>${nav}</div>
<p class="analytics-legend"><span class="analytics-created">Создано</span><span class="analytics-completed">Завершено</span></p>
<ol class="analytics-trend" style="--columns:${bins.length}" aria-label="Созданные и завершённые маршруты по периодам">
${bins.map((bin, index) => `<li><div class="analytics-bars">${series.map(([key, { label }], column) =>
  bar(counts[index][column], key, label, bin)).join("")}</div><span class="analytics-day">${bin.day}</span></li>`).join("")}</ol>
<p class="muted">Нажмите на столбик, чтобы увидеть сотрудников за этот период.</p></section>`;
}

async function analytics(request, env, account, exportMode) {
  const query = new URL(request.url).searchParams;
  const search = (query.get("q") ?? "").trim().slice(0, 120);
  const selectedDepartment = (query.get("department") ?? "").slice(0, 160);
  const period = [7, 30, 90].includes(Number(query.get("period"))) ? Number(query.get("period")) : 30;
  const selectedState = Object.hasOwn(analyticsStates, query.get("state")) ? query.get("state") : "all";
  const bins = analyticsBins(period);
  const selectedSeries = Object.hasOwn(analyticsSeries, query.get("series")) ? query.get("series") : "";
  const selectedBin = selectedSeries ? bins.find(bin => bin.from === query.get("from")) : null;
  const { results } = await env.DB.prepare(`SELECT a.id, a.full_name, a.department, a.route_type, a.start_date, a.due_date, a.sex, a.military_required, a.created_at, a.archived_at,
    ${taskStatesSql} AS task_states,
    (SELECT MAX(occurred_at) FROM workflow_events
      WHERE employee_id=a.id AND (to_status='done' OR (action='military_skipped' AND a.military_required=0))) AS completed_at
    FROM accounts a LEFT JOIN onboarding_details d ON d.employee_id=a.id
    WHERE a.issued_by=? AND a.role='employee' ORDER BY a.created_at DESC`).bind(account.id).all();
  const departments = [...new Set(results.map(row => row.department).filter(Boolean))].sort((a,b) => a.localeCompare(b, "ru"));
  const people = results.filter(row => (!selectedDepartment || row.department === selectedDepartment)
    && (!search || row.full_name.toLowerCase().includes(search.toLowerCase()))).map(row => {
    const tasks = parseTaskStates(row.task_states).map(task => visibleMilitaryTask(row, task));
    const progress = routeSummary(tasks, row, account.demo_access);
    const state = row.archived_at ? "archive" : progress.finished ? "finished" : progress.overdue ? "overdue"
      : tasks.some(task => ["done", "review", "returned"].includes(task.status)) ? "active" : "pending";
    return { ...row, ...progress, tasks, state };
  });
  const counts = Object.fromEntries(Object.keys(analyticsStates).map(key =>
    [key, key === "all" ? people.length : people.filter(row => row.state === key).length]));
  const cohort = selectedBin ? people.filter(row => inAnalyticsBin(row, selectedBin, selectedSeries)) : people;
  const visible = selectedState === "all" ? cohort : cohort.filter(row => row.state === selectedState);
  const chartParams = selectedBin ? { series: selectedSeries, from: selectedBin.from } : {};
  const withQuery = (path, params = {}) => path + "?" + new URLSearchParams({
    q: search, department: selectedDepartment, period, state: selectedState, ...chartParams, ...params,
  });
  const analyticsLink = (params, label, active = false) => `<a class="button button-${active ? "primary" : "outline"}"
    href="${html(withQuery("/staff/analytics/", params))}"${active ? ' aria-current="true"' : ""}>${label}</a>`;
  const employeeHeaders = ["Сотрудник", "Кафедра или подразделение", "Прогресс", "Этапы", "Срок", "Статус"];
  if (exportMode) {
    const stages = new Map([...routes.tasks.faculty, localRulesTask].filter(task => task.position !== 13)
      .map(task => [task.position, { title: task.title, counts: new Map(), late: 0 }]));
    for (const employee of visible) {
      const latePositions = new Set(employee.lateStages.map(task => task.position));
      for (const task of employee.tasks) {
        const stage = stages.get(task.position);
        if (!stage) continue;
        stage.counts.set(task.status, (stage.counts.get(task.status) ?? 0) + 1);
        if (latePositions.has(task.position)) stage.late++;
      }
    }
    const statusPairs = Object.entries(routes.statuses);
    const stageHeaders = ["Этап", ...statusPairs.map(([, title]) => title), "Просрочено"];
    const stageRows = Array.from(stages.values(), stage => [
      stage.title, ...statusPairs.map(([code]) => stage.counts.get(code) ?? 0), stage.late,
    ]);
    return reportCsv("onboarding-analytics.csv", [
      employeeHeaders,
      ...visible.map(row => [row.full_name, row.department, row.percent + "%", row.done + " / " + row.count, row.due_date, analyticsStates[row.state]]),
      [], stageHeaders, ...stageRows,
    ]);
  }
  const average = people.length ? Math.round(people.reduce((sum, row) => sum + row.percent, 0) / people.length) + "%" : "—";
  const kpis = [["Сотрудников", people.length], ["Завершили оформление", counts.archive + counts.finished], ["Средний прогресс", average], ["Просрочены", counts.overdue]];
  const tag = state => state === "overdue" ? "late" : ["archive", "finished"].includes(state) ? "status-done" : "status-waiting";
  const headings = headers => headers.map(label => `<th scope="col">${html(label)}</th>`).join("");
  return page("Аналитика", `<header class="workspace-heading"><h1>Аналитика оформления</h1>
<a class="button button-outline" href="${html(withQuery("/staff/analytics/export/"))}">Скачать CSV</a></header>
<div class="stack">
<form class="panel form-panel analytics-filters" action="/staff/analytics/" method="get">
<input type="hidden" name="period" value="${period}"><input type="hidden" name="state" value="${selectedState}">
${selectedBin ? `<input type="hidden" name="series" value="${selectedSeries}"><input type="hidden" name="from" value="${selectedBin.from}">` : ""}
<div class="field"><label for="analytics-search">Поиск по ФИО</label>
<input id="analytics-search" name="q" type="search" value="${html(search)}" maxlength="120"></div>
<div class="field"><label for="analytics-department">Кафедра или подразделение</label>
<select id="analytics-department" name="department">${options(Object.fromEntries(departments.map(name => [name, name])), "Все подразделения", selectedDepartment)}</select></div>
<div class="actions"><button class="button button-primary">Применить</button><a href="/staff/analytics/">Сбросить</a></div></form>
<section class="panel dash-metrics uko-metrics" aria-label="Сводка аналитики">
${kpis.map(([label, count]) => `<div class="dash-metric"><span>${label}</span><strong>${count}</strong></div>`).join("")}</section>
<div class="analytics-charts">
${analyticsTrend(people, bins, `<nav class="actions" aria-label="Период графика">${[7, 30, 90].map(days =>
  analyticsLink({ period: days, series: "", from: "" }, days + " дней", days === period)).join("")}</nav>`, selectedBin, selectedSeries, withQuery)}
<section class="panel form-panel stack"><h2>Статусы маршрутов</h2><ul class="analytics-status-list">
${Object.entries(analyticsStates).filter(([key]) => key !== "all").map(([key, label]) => `<li>
<a href="${html(withQuery("/staff/analytics/", { state: key }))}"><span>${label}</span><strong>${counts[key]}</strong></a>
<progress max="${people.length || 1}" value="${counts[key]}" aria-label="${label}"></progress></li>`).join("")}</ul></section>
</div>
<section class="panel form-panel analytics-selection" id="analytics-roster"${selectedBin ? ' data-analytics-selection tabindex="-1" aria-labelledby="analytics-roster-heading"' : ""}>
<div class="panel-heading"><h2 id="analytics-roster-heading">Сотрудники</h2><span>${visible.length} из ${cohort.length}</span></div>
${selectedBin ? `<p class="actions"><strong>${analyticsSeries[selectedSeries].label} · ${selectedBin.label}</strong>
${analyticsLink({ series: "", from: "" }, "Сбросить период")}</p>` : ""}
<nav class="actions attention-filters" aria-label="Статус сотрудников">${Object.entries(analyticsStates).map(([key, label]) =>
  analyticsLink({ state: key }, label, key === selectedState)).join("")}</nav>
${visible.length ? `<div class="table-wrap"><table><thead><tr>${headings(employeeHeaders)}</tr></thead><tbody>
${visible.map(row => `<tr><td><a href="/staff/route/${row.id}/">${html(row.full_name)}</a></td><td>${html(row.department)}</td>
<td>${row.percent}%</td><td>${row.done} / ${row.count}</td><td>${row.due_date ? businessDay(row.due_date) : "—"}</td>
<td><span class="status ${tag(row.state)}">${analyticsStates[row.state]}</span></td></tr>`).join("")}</tbody></table></div>`
  : '<p class="muted">По выбранным условиям сотрудников нет.</p>'}</section>
</div>`, { account });
}

async function inbox(request, env, account) {
  if (request.method === "POST") {
    await env.DB.prepare("UPDATE accounts SET inbox_seen_at=? WHERE id=?").bind(Date.now(), account.id).run();
    return redirect("/inbox/");
  }
  const position = staffDuties[account.duty]?.[1] ?? 0;
  let filter = "0";
  let params = [];
  if (account.role === "employee") {
    filter = "e.employee_id = ? AND e.action IN ('return','approve','ready','done')";
    params = [account.id];
  } else if (staffOnly(account)) {
    filter = "owner.issued_by = ? AND e.action = 'submit'";
    params = [account.id];
  } else if (position) {
    filter = "owner.issued_by = ? AND e.position = ? AND e.action = 'ready' AND (e.position <> 2 OR owner.military_required=1)";
    params = [account.issued_by, position];
  }
  const [activity, notices] = await Promise.all([
    env.DB.prepare(`SELECT e.*, t.title, owner.full_name FROM workflow_events e JOIN accounts owner ON owner.id=e.employee_id
      JOIN onboarding_tasks t ON t.employee_id=e.employee_id AND t.position=e.position WHERE ${filter}
      ORDER BY e.id DESC LIMIT 50`).bind(...params).all(),
    env.DB.prepare("SELECT title,href,created_at FROM engagement_notices WHERE account_id=? ORDER BY id DESC LIMIT 50").bind(account.id).all(),
  ]);
  const items = activity.results.map(row => ({
    title: `${actions[row.action]} · ${row.title}${account.role === "employee" ? "" : ` · ${row.full_name}`}`,
    href: taskUrl({ id: row.employee_id }, row.position), created_at: row.occurred_at, note: row.note,
  })).concat(notices.results).sort((a, b) => b.created_at - a.created_at).slice(0, 60);
  const upcoming = account.role === "employee" ? await env.DB.prepare(`SELECT starts_at FROM visit_slots
    WHERE employee_id=? AND state='accepted' AND starts_at>? ORDER BY starts_at LIMIT 1`).bind(account.id, Date.now()).first() : null;
  const pending = account.due_date ? await env.DB.prepare(`SELECT COUNT(*) AS n FROM onboarding_tasks
    WHERE employee_id=? AND status NOT IN ('done','skipped')`).bind(account.id).first() : null;
  const reminders = [
    ...(upcoming ? [`Визит в УКО — ${promptDate(upcoming.starts_at)}`] : []),
    ...(pending?.n ? [`Срок оформления — ${businessDay(account.due_date)}${account.due_date < moscowDay() ? " · просрочено" : ""}`] : []),
  ];
  return page("Уведомления", `${sectionHeader("Уведомления", "Решения по документам, новые задачи и напоминания.")}
<div class="stack">${reminders.length ? `<section class="panel form-panel"><h2>Напоминания</h2><ul class="staff-tasks">${reminders.map(label => `<li>${html(label)}</li>`).join("")}</ul></section>` : ""}
<section class="panel form-panel"><div class="heading-action"><h2>События</h2>${items.some(item => item.created_at > account.inbox_seen_at) ? buttonForm("/inbox/", "Отметить всё прочитанным", undefined, "", true) : ""}</div>
${items.length ? `<ul class="events">${items.map(item => `<li><a href="${html(item.href)}"><strong>${html(item.title)}</strong></a>
${item.created_at > account.inbox_seen_at ? '<span class="status status-ready">Новое</span>' : ""}
<small>${html(promptDate(item.created_at))}</small>${item.note ? `<p class="message-text">${html(item.note)}</p>` : ""}</li>`).join("")}</ul>` : '<p class="muted">Новых событий пока нет. Здесь появятся изменения по маршруту.</p>'}</section></div>`, { account });
}

function moscowMinute(input) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input) || !validDay(input.slice(0, 10))) return null;
  const ms = new Date(input + ":00+03:00").getTime();
  return Number.isFinite(ms) && input.slice(11, 13) <= "23" && input.slice(14) <= "59" ? ms : null;
}

function formValue(form, name) {
  return (form?.get(name) ?? "").trim();
}

function formTime() {
  return '<div class="field"><label for="starts_at">Дата и время (Москва)</label><input id="starts_at" name="starts_at" type="datetime-local" required></div>';
}

const visitStates = { open: "Свободно", requested: "Ожидает подтверждения", accepted: "Подтверждён", cancelled: "Отменён" };
const passStates = { none: "", pending: "Ожидает оформления", issued: "Пропуск в УКО оформлен" };

async function visits(request, env, account, action) {
  const db = env.DB;
  const isEmployee = account.role === "employee";
  const isHr = staffOnly(account);
  const scope = isHr ? account.id : account.issued_by;
  const now = Date.now();
  if (request.method === "POST") {
    const form = await readForm(request);
    if (!form) return problem("Не удалось прочитать форму", "Заполните данные визита ещё раз.", 400, account);
    if (action === "publish" && isHr) {
      const starts = moscowMinute(formValue(form, "starts_at"));
      const address = formValue(form, "location");
      if (!starts || starts <= now || !address || address.length > 150) return problem("Проверьте время и адрес", "Укажите будущую дату и место приёма.", 400, account);
      const inserted = await db.prepare(`INSERT INTO visit_slots (id,owner_id,starts_at,location) VALUES (?,?,?,?)
        ON CONFLICT(owner_id,starts_at) DO NOTHING`).bind(crypto.randomUUID(), scope, starts, address).run();
      return inserted.meta.changes ? redirect("/visits/") : problem("Время уже опубликовано", "Выберите другое время.", 409, account);
    }
    const slot = await db.prepare("SELECT * FROM visit_slots WHERE id=? AND owner_id=?")
      .bind(formValue(form, "slot"), scope).first();
    if (!slot) return problem("Визит недоступен", "Откройте список визитов.", 404, account);
    const conditions = "id=? AND state=? AND pass_status=?";
    let state, pass, candidate = slot.employee_id, target, notification;
    if (action === "book" && isEmployee && slot.state === "open" && slot.starts_at > now) {
      const openTask = await taskFor(db, account.id, 1);
      if (openTask?.status !== "done") return problem("Запись пока недоступна", "Сначала дождитесь согласования комплекта документов.", 409, account);
      state = "requested"; pass = form.get("pass") === "yes" ? "pending" : "none";
      candidate = account.id; target = scope; notification = "Поступила заявка на визит в УКО";
    } else if (action === "accept" && isHr && slot.state === "requested" && slot.starts_at > now) {
      state = "accepted"; pass = slot.pass_status; target = candidate; notification = "УКО подтвердило время визита";
    } else if (action === "cancel" && ["requested", "accepted"].includes(slot.state) && (isHr || candidate === account.id)) {
      state = "cancelled"; pass = "none"; target = isHr ? candidate : scope; notification = "Визит в УКО отменён";
    } else if (action === "pass" && isHr && slot.state === "accepted" && slot.pass_status === "pending") {
      state = "accepted"; pass = "issued"; target = candidate; notification = "Разовый пропуск для визита оформлен";
    } else {
      return problem("Действие недоступно", "Статус изменился или у роли нет нужных прав.", 409, account);
    }
    const match = [slot.id, slot.state, slot.pass_status];
    const result = await db.batch([
      db.prepare(`INSERT INTO engagement_notices(account_id,title,href,created_at)
        SELECT ?,?,'/visits/',? FROM visit_slots WHERE ${conditions}`).bind(target, notification, now, ...match),
      db.prepare(`UPDATE visit_slots SET state=?,pass_status=?,employee_id=? WHERE ${conditions}`).bind(state, pass, candidate, ...match),
    ]);
    return result.at(-1).meta.changes ? redirect("/visits/") : problem("Время уже занято", "Обновите список визитов.", 409, account);
  }

  const parameters = isEmployee ? [scope, account.id, now] : [scope];
  const scoped = isEmployee ? "v.owner_id=? AND (v.employee_id=? OR (v.starts_at>? AND v.state='open'))"
    : "v.owner_id=?";
  const { results } = await db.prepare(`SELECT v.*,a.full_name FROM visit_slots v LEFT JOIN accounts a ON a.id=v.employee_id
    WHERE ${scoped} ORDER BY v.starts_at LIMIT 150`).bind(...parameters).all();
  const canBook = isEmployee && (await taskFor(db, account.id, 1))?.status === "done";
  const visitCards = results.map(row => {
    const hidden = `<input type="hidden" name="slot" value="${row.id}">`;
    const controls = [];
    if (canBook && row.state === "open") controls.push(buttonForm("/visits/book/", "Записаться", undefined,
      hidden + '<label class="check-option"><input type="checkbox" name="pass" value="yes">Нужен разовый пропуск</label>'));
    if (isHr && row.state === "requested") controls.push(buttonForm("/visits/accept/", "Подтвердить визит", undefined, hidden));
    if ((isHr || row.employee_id === account.id) && ["requested", "accepted"].includes(row.state)) {
      controls.push(buttonForm("/visits/cancel/", "Отменить визит", undefined, hidden, true));
    }
    if (isHr && row.state === "accepted" && row.pass_status === "pending") controls.push(buttonForm("/visits/pass/", "Отметить пропуск оформленным", undefined, hidden));
    return `<article class="panel form-panel stack"><div><h2>${html(promptDate(row.starts_at))}</h2><p class="muted">${html(row.location)}${row.full_name && !isEmployee ? " · " + html(row.full_name) : ""}</p>
<p><span class="status status-${row.state === "accepted" ? "done" : row.state === "requested" ? "review" : "waiting"}">${html(visitStates[row.state])}</span>
${row.pass_status !== "none" ? `<span class="status status-ready">${html(passStates[row.pass_status])}</span>` : ""}</p></div>
<div class="actions">${controls.join("")}</div></article>`;
  }).join("");
  return page("Визиты в УКО", `${sectionHeader(isEmployee ? "Визиты и встречи" : "Визиты в УКО", "Запись на приём и пропуск на конкретный визит. Кампусная карта оформляется отдельно.")}
${isEmployee ? '<p><a class="button button-outline" href="/department/">Онлайн-встречи с кафедрой</a></p>' : ""}
<div class="stack">${isHr ? `<section class="panel form-panel"><h2>Открыть время для записи</h2>
${buttonForm("/visits/publish/", "Опубликовать время", undefined, formTime() + field("location", "Адрес и кабинет"))}</section>` : ""}
${isEmployee && !canBook ? '<p class="panel form-panel muted">Запись откроется после согласования комплекта документов.</p>' : ""}
${visitCards || '<p class="panel form-panel muted">Доступных визитов и заявок пока нет.</p>'}</div>`, { account });
}

async function department(request, env, account, action) {
  const db = env.DB;
  const isEmployee = account.role === "employee";
  const isHr = staffOnly(account);
  const owner = isHr ? account.id : account.issued_by;
  if (request.method === "POST") {
    const form = await readForm(request, 16384);
    if (!form) return problem("Не удалось прочитать форму", "Откройте раздел встреч и повторите.", 400, account);
    if (action === "publish" && !isEmployee) {
      const departmentName = isHr ? formValue(form, "department") : account.department;
      const title = formValue(form, "title");
      const agenda = formValue(form, "agenda");
      const time = moscowMinute(formValue(form, "starts_at"));
      let meetingUrl;
      try { meetingUrl = new URL(formValue(form, "meeting_url")); } catch {}
      const allowedDepartment = await db.prepare("SELECT id FROM accounts WHERE issued_by=? AND role='employee' AND department=? LIMIT 1").bind(owner, departmentName).first();
      if (!allowedDepartment || !title || title.length > 150 || agenda.length > 1500 || !time || time <= Date.now() ||
        !meetingUrl || meetingUrl.protocol !== "https:" || meetingUrl.username || meetingUrl.password || meetingUrl.href.length > 500) {
        return problem("Проверьте данные встречи", "Выберите подразделение, будущую дату и укажите HTTPS-ссылку на онлайн-встречу.", 400, account);
      }
      const id = crypto.randomUUID();
      await db.batch([
        db.prepare("INSERT INTO department_meetings VALUES (?,?,?,?,?,?,?)").bind(id, owner, departmentName, title, agenda, time, meetingUrl.href),
        db.prepare(`INSERT INTO engagement_notices(account_id,title,href,created_at)
          SELECT id,?,'/department/',? FROM accounts WHERE role='employee' AND issued_by=? AND department=?`)
          .bind("Назначена онлайн-встреча · " + title, Date.now(), owner, departmentName),
      ]);
      return redirect("/department/");
    }
    if (action === "respond" && isEmployee && ["yes", "no"].includes(form.get("response"))) {
      const result = await db.prepare(`INSERT INTO meeting_responses(meeting_id,employee_id,response)
        SELECT id,?,? FROM department_meetings WHERE id=? AND owner_id=? AND department=? AND starts_at>?
        ON CONFLICT(meeting_id,employee_id) DO UPDATE SET response=excluded.response`)
        .bind(account.id, form.get("response"), formValue(form, "meeting"), owner, account.department, Date.now()).run();
      return result.meta.changes ? redirect("/department/") : problem("Встреча недоступна", "Проверьте список встреч подразделения.", 404, account);
    }
    return problem("Действие недоступно", "Проверьте права роли.", 403, account);
  }
  const filters = isHr ? "" : "AND m.department=?";
  const params = isHr ? [owner] : [owner, account.department];
  const [{ results: meetings }, { results: roster }] = await Promise.all([
    db.prepare(`SELECT m.*, (SELECT response FROM meeting_responses s WHERE s.meeting_id=m.id AND s.employee_id=?) AS response,
      (SELECT COUNT(*) FROM meeting_responses s WHERE s.meeting_id=m.id AND s.response='yes') AS attending
      FROM department_meetings m WHERE m.owner_id=? ${filters} ORDER BY m.starts_at DESC LIMIT 100`).bind(account.id, ...params).all(),
    isEmployee ? Promise.resolve({ results: [] }) : db.prepare(`SELECT a.full_name,a.department,
      (SELECT COUNT(*) FROM onboarding_tasks t WHERE t.employee_id=a.id AND t.status='done') AS done,
      (SELECT COUNT(*) FROM onboarding_tasks t WHERE t.employee_id=a.id AND t.status<>'skipped') AS total
      FROM accounts a WHERE role='employee' AND issued_by=? ${isHr ? "" : "AND department=?"} ORDER BY full_name LIMIT 200`).bind(...params).all(),
  ]);
  const dates = meetings.map(meeting => `<article class="panel form-panel"><h2>${html(meeting.title)}</h2>
<p class="muted">${html(promptDate(meeting.starts_at))} · ${html(meeting.department)}</p>
${meeting.agenda ? `<p class="message-text">${html(meeting.agenda)}</p>` : ""}
<p><a href="${html(meeting.meeting_url)}">Открыть ссылку на встречу</a></p>${isEmployee && meeting.starts_at > Date.now() ? `
<form action="/department/respond/" method="post" class="actions"><input type="hidden" name="meeting" value="${meeting.id}">
<button class="button button-${meeting.response === "yes" ? "primary" : "outline"}" name="response" value="yes">Буду участвовать</button>
<button class="button button-${meeting.response === "no" ? "primary" : "outline"}" name="response" value="no">Не смогу</button></form>
${meeting.response ? `<p class="muted" role="status">${meeting.response === "yes" ? "Участие подтверждено." : "Отказ сохранён."}</p>` : ""}` : ""}
${!isEmployee ? `<p class="muted">Подтвердили участие: ${meeting.attending}</p>` : ""}</article>`).join("");
  const names = [...new Set(roster.map(row => row.department))];
  return page("Кафедра и встречи", `${sectionHeader(isEmployee ? "Онлайн-встречи" : "Кафедра и онлайн-встречи", isEmployee ? "Приглашения вашего подразделения." : "Планирование встреч и прогресс сотрудников подразделения.")}
<div class="stack">${!isEmployee ? `<section class="panel form-panel"><h2>Назначить онлайн-встречу</h2>
${roster.length ? buttonForm("/department/publish/", "Опубликовать встречу", undefined,
  (isHr ? `<div class="field"><label for="department">Кафедра или подразделение</label><select required name="department" id="department">${options(Object.fromEntries(names.map(name => [name, name])), "Выберите подразделение")}</select></div>` : "")
  + field("title", "Название встречи") + formTime() + field("meeting_url", "Ссылка на встречу", { type: "url", max: 500 }) + textarea("agenda", "Повестка"))
  : '<p class="muted">Встречу можно создать, когда в подразделении есть сотрудники.</p>'}</section>
<section class="panel form-panel"><h2>Сотрудники</h2>${roster.length ? `<ul class="staff-tasks">${roster.map(row => `<li><strong>${html(row.full_name)}</strong> · ${html(row.department)} · ${row.done} из ${row.total} этапов выполнено</li>`).join("")}</ul>` : '<p class="muted">Сотрудников ещё нет.</p>'}</section>` : ""}
${dates || '<p class="panel form-panel muted">Онлайн-встречи пока не назначены.</p>'}</div>`, { account });
}

async function resources(env, account) {
  const [tasks, locations] = await Promise.all([
    env.DB.prepare("SELECT * FROM onboarding_tasks WHERE employee_id=? ORDER BY position").bind(account.id).all(),
    directoryFor(env.DB, account.issued_by),
  ]);
  const forms = documentSpec(account, 1).filter(item => item.url);
  return page("Бланки и контакты", `${sectionHeader("Бланки и контакты", "Документы и места прохождения этапов вашего маршрута.")}
<div class="prep-grid"><section class="panel form-panel"><h2>Бланки для оформления</h2>
<ul class="staff-tasks">${forms.map(item => `<li><a href="${html(item.url)}">${html(item.label)}</a>${item.required ? ' <small>Обязательно</small>' : ""}</li>`).join("")}</ul>
<ul class="staff-tasks"><li><a href="https://www.fa.ru/employee/applying/guide/">Официальный порядок оформления</a></li>
<li><a href="${officialInstructions}">Перечень документов университета</a></li>
<li><a href="https://www.fa.ru/upload/constructor/ae8/18fdn0i7p61gaw5doq8h8uybrw9sr8gn/image.png">Образец заполнения бланка</a></li></ul></section>
<section class="panel form-panel"><h2>Инструктажи и подразделения</h2>
${tasks.results.filter(task => task.position > 1 && task.status !== "skipped").map(task => `<details class="file-slot">
<summary>${html(task.title)}</summary>${locationInfo(task.position, locations[task.position])}${taskLinks(task)}</details>`).join("")}</section></div>`, { account });
}

async function referral(env, account) {
  const task = await taskFor(env.DB, account.id, 3);
  if (!["ready", "done"].includes(task?.status)) return problem("Направление пока недоступно", "Дождитесь согласования документов.", 409, account);
  const place = (await directoryFor(env.DB, account.issued_by))[3];
  return page("Направление на медосмотр", `${sectionHeader("Направление на предварительный медосмотр", "Образец")}
<section class="panel form-panel"><dl class="credentials"><div><dt>Сотрудник</dt><dd>${html(account.full_name)}</dd></div>
<div><dt>Подразделение</dt><dd>${html(account.department)}</dd></div></dl><h2>Место проведения</h2>${locationInfo(3, place)}
<p><a href="${taskUrl(account,3)}">К этапу медосмотра</a></p></section>`, { account, layout: "narrow" });
}

async function engagementHandle(request, env, url) {
  const path = url.pathname;
  const visit = /^\/visits\/(?:(publish|book|accept|cancel|pass)\/)?$/.exec(path);
  const meetings = /^\/department\/(?:(publish|respond)\/)?$/.exec(path);
  const shared = ["/staff/analytics/", "/staff/analytics/export/", "/inbox/", "/employee/resources/", "/employee/referral/"].includes(path);
  if (!visit && !meetings && !shared) return null;
  const choice = (visit ?? meetings)?.[1];
  const methods = choice ? ["POST"] : path === "/inbox/" ? ["GET","POST"] : ["GET"];
  if (!methods.includes(request.method)) return problem("Действие недоступно", "Откройте раздел приложения.", 405);
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) {
    return problem("Запрос отклонён", "Повторите действие на сайте приложения.", 403);
  }
  const account = await sessionFor(env.DB, request);
  if (!account) return redirect("/sign-in/");
  if (account.must_change) return redirect("/employee/password/");
  if (path === "/inbox/") return inbox(request, env, account);
  const employee = account.role === "employee";
  const hr = staffOnly(account);
  if (path.startsWith("/staff/analytics/") && hr) return analytics(request, env, account, path.endsWith("export/"));
  if (visit && (hr || employee)) return visits(request, env, account, choice);
  if (meetings && (hr || employee)) return department(request, env, account, choice);
  if (path === "/employee/resources/" && employee) return resources(env, account);
  if (path === "/employee/referral/" && employee) return referral(env, account);
  return problem("Нет доступа", "Этот раздел доступен другой роли.", 403, account);
}

return worker; }
const completedGuides = new Set();
let clearGuideListeners;

function initializeCabinetGuide() {
  const opener = document.querySelector("[data-open-guide]");
  const dialog = document.querySelector(".cabinet-guide");
  if (!opener || !dialog || !dialog.show) return;

  const key = "staff-onboarding:guide:" + dialog.dataset.guideKey;
  const steps = Array.from(dialog.querySelectorAll("[data-guide-step]"));
  const back = dialog.querySelector("[data-guide-back]");
  const next = dialog.querySelector("[data-guide-next]");
  const progress = dialog.querySelector("progress");
  let index = 0;
  let highlighted;
  const spotlight = document.createElement("div");
  spotlight.className = "guide-spotlight";
  spotlight.hidden = true;
  spotlight.setAttribute("aria-hidden", "true");
  dialog.before(spotlight);

  function stepTarget() {
    return document.getElementById(steps[index].dataset.guideStep);
  }
  function positionGuide() {
    if (!dialog.open) return;
    const gutter = 12;
    const gap = 16;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const { width, height } = dialog.getBoundingClientRect();
    const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
    const box = stepTarget()?.getBoundingClientRect();
    const place = (left, top, side, arrow) => {
      Object.assign(dialog.style, { left: `${left}px`, top: `${top}px` });
      if (side) {
        dialog.dataset.side = side;
        dialog.style.setProperty("--guide-arrow", `${arrow}px`);
      } else {
        delete dialog.dataset.side;
      }
    };
    if (!box || box.bottom <= 0 || box.top >= viewportHeight || box.right <= 0 || box.left >= viewportWidth) {
      spotlight.hidden = true;
      place(clamp((viewportWidth - width) / 2, gutter, viewportWidth - width - gutter),
        clamp(viewportHeight - height - gutter, gutter, viewportHeight - height - gutter));
      return;
    }
    const left = Math.max(2, box.left - 5);
    const top = Math.max(2, box.top - 5);
    const right = Math.min(viewportWidth - 2, box.right + 5);
    const bottom = Math.min(viewportHeight - 2, box.bottom + 5);
    const centerX = (right + left) / 2;
    const centerY = (bottom + top) / 2;
    Object.assign(spotlight.style, {
      left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px`,
    });
    spotlight.hidden = false;
    const alignedTop = clamp(centerY - height / 2, gutter, viewportHeight - height - gutter);
    const alignedLeft = clamp(centerX - width / 2, gutter, viewportWidth - width - gutter);
    if (right + gap + width + gutter <= viewportWidth || left - gap - width >= gutter) {
      const onRight = right + gap + width + gutter <= viewportWidth;
      place(onRight ? right + gap : left - gap - width, alignedTop, onRight ? "right" : "left",
        clamp(centerY - alignedTop - 6, 12, height - 24));
    } else if (bottom + gap + height + gutter <= viewportHeight || top - gap - height >= gutter) {
      const below = bottom + gap + height + gutter <= viewportHeight;
      place(alignedLeft, below ? bottom + gap : top - gap - height, below ? "bottom" : "top",
        clamp(centerX - alignedLeft - 6, 12, width - 24));
    } else {
      place(alignedLeft, centerY > viewportHeight / 2 ? gutter : viewportHeight - height - gutter);
    }
  }
  function showStep() {
    steps.forEach((step, position) => {
      step.hidden = position !== index;
      step.querySelector("h2").id = position === index ? "guide-title" : "";
    });
    dialog.querySelector("[data-guide-counter]").textContent = `Шаг ${index + 1} из ${steps.length}`;
    progress.value = index + 1;
    back.disabled = index === 0;
    next.textContent = index === steps.length - 1 ? "Готово" : "Далее";
    if (dialog.open) {
      const target = stepTarget();
      const bounds = target?.getBoundingClientRect();
      if (bounds && (bounds.top < 12 || bounds.bottom > window.innerHeight - 12)) {
        target.scrollIntoView({ block: bounds.height > window.innerHeight / 2 ? "start" : "center", behavior: "instant" });
      }
      positionGuide();
    }
  }
  function openGuide() {
    highlighted?.classList.remove("guide-focus");
    index = 0;
    dialog.show();
    showStep();
    next.focus({ preventScroll: true });
  }
  opener.addEventListener("click", openGuide);
  back.addEventListener("click", () => { if (index > 0) { index--; showStep(); } });
  next.addEventListener("click", () => {
    if (index === steps.length - 1) dialog.close();
    else { index++; showStep(); }
  });
  dialog.querySelector("[data-guide-target]").addEventListener("click", () => {
    dialog.close();
    highlighted = document.getElementById(steps[index].dataset.guideStep);
    if (!highlighted) return;
    if (!highlighted.hasAttribute("tabindex")) highlighted.setAttribute("tabindex", "-1");
    highlighted.classList.add("guide-focus");
    highlighted.addEventListener("blur", () => highlighted.classList.remove("guide-focus"), { once: true });
    highlighted.focus({ preventScroll: true });
    highlighted.scrollIntoView({ block: "center" });
  });
  const listeners = new AbortController();
  clearGuideListeners = () => listeners.abort();
  window.addEventListener("resize", positionGuide, { signal: listeners.signal });
  window.addEventListener("scroll", positionGuide, { capture: true, signal: listeners.signal });
  document.addEventListener("keydown", event => {
    if (dialog.open && event.key === "Escape") {
      event.preventDefault();
      dialog.close();
      opener.focus({ preventScroll: true });
    }
  }, { signal: listeners.signal });
  dialog.addEventListener("close", () => {
    spotlight.hidden = true;
    completedGuides.add(key);
    try { localStorage.setItem(key, "1"); } catch {}
  });

}

function initializeQuickLogin(section) {
  const choices = Array.from(section.querySelectorAll("button[aria-controls]"), button => ({
    button,
    form: section.querySelector("#" + button.getAttribute("aria-controls")),
  }));
  function selectChoice(active) {
    for (const choice of choices) {
      choice.form.hidden = choice !== active;
      choice.button.setAttribute("aria-expanded", String(!choice.form.hidden));
    }
    active?.form.querySelector("select").focus();
  }
  for (const choice of choices) {
    choice.button.addEventListener("click", () => selectChoice(choice.form.hidden ? choice : null));
    choice.form.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      selectChoice(null);
      choice.button.focus();
    });
  }
}

function initializePageControls() {
const quickLogin = document.getElementById("quick-login");
if (quickLogin) initializeQuickLogin(quickLogin);
clearGuideListeners?.();
clearGuideListeners = undefined;
initializeCabinetGuide();
const button = document.querySelector("#copy-credentials");

if (button && navigator.clipboard) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const url = document.querySelector("#issued-url").textContent;
    const login = document.querySelector("#issued-login").textContent;
    const password = document.querySelector("#issued-password").textContent;
    const feedback = document.querySelector("#copy-feedback");
    try {
      await navigator.clipboard.writeText(`Вход: ${url}\nЛогин: ${login}\nВременный пароль: ${password}`);
      feedback.textContent = "Данные скопированы.";
    } catch {
      feedback.textContent = "Выделите логин и пароль и скопируйте их вручную.";
    }
  });
}

}
function openBrowserStorage(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("demo");
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("IndexedDB is blocked by another tab"));
    };
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function loadSnapshot(storage) {
  return new Promise((resolve, reject) => {
    const request = storage.transaction("demo").objectStore("demo").get("snapshot");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveSnapshot(storage, snapshot) {
  return new Promise((resolve, reject) => {
    const transaction = storage.transaction("demo", "readwrite");
    transaction.objectStore("demo").put(snapshot, "snapshot");
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
}

function openBrowserDatabase(SQL, snapshot) {
  const database = new SQL.Database(snapshot);
  try {
    database.run("PRAGMA foreign_keys = ON");
    const version = database.exec("PRAGMA user_version")[0].values[0][0];
    for (const [index, migration] of migrations.entries()) {
      if (index >= version) database.run(migration);
    }
    database.run(`PRAGMA user_version = ${migrations.length}`);
    database.run("CREATE TABLE IF NOT EXISTS browser_files (key TEXT PRIMARY KEY, content BLOB NOT NULL)");
    database.run("CREATE TABLE IF NOT EXISTS onboarding_details (employee_id TEXT PRIMARY KEY REFERENCES accounts(id), passport_series TEXT NOT NULL DEFAULT '', passport_number TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', education TEXT NOT NULL DEFAULT '', contract_ready INTEGER NOT NULL DEFAULT 0, pass_state TEXT NOT NULL DEFAULT 'none', work_login TEXT NOT NULL DEFAULT '', work_password TEXT NOT NULL DEFAULT '');");
    database.run(`CREATE TABLE IF NOT EXISTS pass_orders (
      employee_id TEXT PRIMARY KEY REFERENCES accounts(id), visit_date TEXT, location TEXT, profile TEXT,
      collection_at INTEGER, order_ref TEXT, pickup TEXT, updated_at INTEGER NOT NULL
    )`);
    const wasFacultyFlow = database.exec("SELECT 1 FROM sqlite_master WHERE name='browser_faculty_flow'");
    const rollbackApplied = database.exec("SELECT 1 FROM sqlite_master WHERE name='browser_faculty_flow_reverted'");
    if (wasFacultyFlow.length && !rollbackApplied.length) {
      // Retain the meeting records and audit history while restoring the previous route.
      database.run(`BEGIN;
        UPDATE onboarding_tasks SET status='skipped', revision=revision+1 WHERE position=13 AND status<>'skipped';
        UPDATE onboarding_tasks SET status='ready', revision=revision+1
          WHERE position IN (8,9) AND status='waiting' AND EXISTS (
            SELECT 1 FROM onboarding_tasks document
            WHERE document.employee_id=onboarding_tasks.employee_id AND document.position=1 AND document.status='done');
        CREATE TABLE browser_faculty_flow_reverted (applied INTEGER);
        COMMIT;`);
      database.needsSave = true;
    }
    const cleanupApplied = database.exec("SELECT 1 FROM sqlite_master WHERE name = 'browser_removed_fixture_pdfs'");
    if (!cleanupApplied.length) {
      database.run(`BEGIN;
        CREATE TEMP TABLE old_fixture_keys AS
          SELECT f.object_key FROM file_versions f JOIN browser_files b ON b.key = f.object_key
          WHERE f.content_type = 'application/pdf'
            AND (f.original_name GLOB 'Учебный-файл-[0-9].pdf'
              OR f.original_name GLOB 'Исправленный-учебный-файл-[0-9].pdf')
            AND instr(b.content, CAST('Onboarding demonstration - document ' AS BLOB)) > 0;
        DELETE FROM browser_files WHERE key IN (SELECT object_key FROM old_fixture_keys);
        DELETE FROM file_versions WHERE object_key IN (SELECT object_key FROM old_fixture_keys);
        DROP TABLE old_fixture_keys;
        CREATE TABLE browser_removed_fixture_pdfs (applied INTEGER);
        COMMIT;`);
      database.needsSave = true;
    }
    if (!database.exec("SELECT 1 FROM sqlite_master WHERE name='browser_demo_copy_updated'").length) {
      database.run(`BEGIN;
        UPDATE workflow_events SET note='Отметка при заполнении примера' WHERE note='Учебная отметка'
          AND employee_id IN (SELECT id FROM accounts WHERE username='demo-' || id);
        UPDATE onboarding_details SET education='Высшее' WHERE education='Высшее (учебные данные)'
          AND employee_id IN (SELECT id FROM accounts WHERE username='demo-' || id);
        UPDATE accounts SET department='Отдел сопровождения' WHERE department='Учебный отдел' AND username='demo-' || id;
        UPDATE category_labels SET label='Вспомогательный персонал'
          WHERE category='support' AND label='Учебно-вспомогательный персонал';
        UPDATE pass_orders SET profile=replace(replace(profile, '"Высшее (учебные данные)"', '"Высшее"'),
          '"Учебный отдел"', '"Отдел сопровождения"')
          WHERE employee_id IN (SELECT id FROM accounts WHERE username='demo-' || id)
          AND (instr(profile, '"Высшее (учебные данные)"')>0 OR instr(profile, '"Учебный отдел"')>0);
        CREATE TABLE browser_demo_copy_updated (applied INTEGER);
        COMMIT;`);
      database.needsSave = true;
    }
    if (!database.exec("SELECT 1 FROM sqlite_master WHERE name='browser_pps_tz'").length) {
      database.run(`BEGIN;
        ALTER TABLE accounts ADD COLUMN military_required INTEGER;
        ALTER TABLE accounts ADD COLUMN position_title TEXT NOT NULL DEFAULT '';
        ALTER TABLE accounts ADD COLUMN competition INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE accounts ADD COLUMN legacy_documents INTEGER NOT NULL DEFAULT 0;
        UPDATE accounts SET legacy_documents=1 WHERE role='employee' AND (
          EXISTS (SELECT 1 FROM file_versions WHERE employee_id=accounts.id AND position=1)
          OR EXISTS (SELECT 1 FROM onboarding_tasks WHERE employee_id=accounts.id AND position=1 AND status IN ('review','returned','done')));
        UPDATE accounts SET military_required=CASE sex WHEN 'M' THEN 1 WHEN 'F' THEN 0 END,
          start_date=COALESCE(NULLIF(start_date,''),date(created_at / 1000,'unixepoch','+7 days')),
          position_title=CASE WHEN route_type IN ('faculty','research','teacher') THEN 'Преподаватель' ELSE '' END
          WHERE role='employee';
        UPDATE accounts SET start_date=date(start_date,'-9 days')
          WHERE role='employee' AND username='demo-' || id AND route_type='research';
        `);
      for (const [id, departmentStatus, contractStatus, medicalStatus] of database.exec(`SELECT a.id,d.status,c.status,m.status
        FROM accounts a JOIN onboarding_tasks d ON d.employee_id=a.id AND d.position=1
        JOIN onboarding_tasks c ON c.employee_id=a.id AND c.position=8
        JOIN onboarding_tasks m ON m.employee_id=a.id AND m.position=3
        WHERE a.role='employee'`)[0]?.values ?? []) {
        const status = contractStatus === "done" ? "skipped"
          : departmentStatus === "done" && medicalStatus === "done" ? "ready" : "waiting";
        database.run("INSERT OR IGNORE INTO onboarding_tasks(employee_id, position, title, description, status, resources) VALUES (?,14,?,?,?,'[]')",
          [id, "Ознакомление с локальными нормативными актами", "Получите у УКО действующие локальные акты и подтвердите ознакомление.", status]);
      }
      database.run(`UPDATE onboarding_tasks SET status='waiting',revision=revision+1
        WHERE status='ready' AND ((position=8 AND EXISTS (SELECT 1 FROM onboarding_tasks t WHERE t.employee_id=onboarding_tasks.employee_id
          AND t.position IN (1,3,14) AND t.status NOT IN ('done','skipped')))
        OR (position=9 AND EXISTS (SELECT 1 FROM onboarding_tasks t WHERE t.employee_id=onboarding_tasks.employee_id AND t.position=8 AND t.status<>'done'))
        OR (position BETWEEN 10 AND 12 AND EXISTS (SELECT 1 FROM onboarding_tasks t WHERE t.employee_id=onboarding_tasks.employee_id
          AND t.position IN (2,3,4,5,6,7,9) AND t.status NOT IN ('done','skipped'))));
        CREATE TABLE browser_pps_tz (applied INTEGER);
        COMMIT;`);
      database.needsSave = true;
    }
    if (version < migrations.length) database.needsSave = true;
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

function browserBindings(database) {
  let dirty = Boolean(database.needsSave);

  function prepare(sql, params = []) {
    const query = one => {
      const statement = database.prepare(sql);
      try {
        statement.bind(params);
        const results = [];
        while (statement.step()) {
          results.push(statement.getAsObject());
          if (one) break;
        }
        if (/^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql)) dirty = true;
        return results;
      } finally {
        statement.free();
      }
    };
    return {
      bind: (...values) => prepare(sql, values),
      first: () => query(true)[0] ?? null,
      all: () => ({ results: query(false) }),
      run() {
        database.run(sql, params);
        dirty = true;
        return { meta: { changes: database.getRowsModified() } };
      },
    };
  }

  const DB = {
    prepare,
    batch(statements) {
      database.run("BEGIN");
      try {
        const result = statements.map(statement => statement.run());
        database.run("COMMIT");
        return result;
      } catch (error) {
        database.run("ROLLBACK");
        throw error;
      }
    },
  };
  const FILES = {
    put: (key, bytes) => prepare("INSERT INTO browser_files VALUES (?, ?)")
      .bind(key, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).run(),
    get(key) {
      const file = prepare("SELECT content FROM browser_files WHERE key = ?").bind(key).first();
      return file ? { body: file.content, size: file.content.byteLength } : null;
    },
    delete: key => prepare("DELETE FROM browser_files WHERE key = ?").bind(key).run(),
  };
  return { env: { DB, FILES, browserDemo: true }, changed: () => dirty };
}

const progressFileFormat = "fu-onboarding-progress/v1";
const workspaceCookie = "__Host-pps-demo";

function encodeProgressData(bytes) {
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return btoa(chunks.join(""));
}

function decodeProgressData(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function exportProgress(database, cookies) {
  const workspace = cookies[workspaceCookie];
  return JSON.stringify({
    format: progressFileFormat,
    data: encodeProgressData(database.export()),
    workspace: /^[a-f0-9]{64}$/.test(workspace ?? "") ? workspace : undefined,
  });
}

function importProgress(SQL, source) {
  const file = JSON.parse(source);
  if (file?.format !== progressFileFormat || typeof file.data !== "string"
      || (file.workspace !== undefined && !/^[a-f0-9]{64}$/.test(file.workspace))) {
    throw new Error("Unrecognized progress file");
  }
  const bytes = decodeProgressData(file.data);
  const probe = new SQL.Database(bytes);
  try {
    const schema = probe.exec(`SELECT count(*) FROM sqlite_master WHERE type='table'
      AND name IN ('accounts','onboarding_tasks','workflow_events','demo_workspaces')`);
    if (schema[0]?.values[0]?.[0] !== 4 || probe.exec("PRAGMA quick_check")[0]?.values[0]?.[0] !== "ok") {
      throw new Error("Invalid progress database");
    }
  } finally {
    probe.close();
  }
  return {
    database: openBrowserDatabase(SQL, bytes),
    cookies: file.workspace ? { [workspaceCookie]: file.workspace } : {},
  };
}

(() => {
  const virtualOrigin = "https://onboarding.invalid";
  const entryPath = "/";
  const storageName = `staff-onboarding:${location.pathname.replace(/\/index\.html$/, "/")}`;
  const backupKey = storageName + ":backup";
  const parser = new DOMParser();
  // Fetch strips cookie headers from browser requests and responses. These headers stay inside the demo.
  const worker = createWorker(class extends Response {
    constructor(body, options) {
      super(body, options);
      Object.defineProperty(this, "headers", { value: new Headers(options?.headers) });
    }
  });
  let storage;
  let SQL;
  let database;
  let cookies = {};
  let busy = false;
  let renderedPath;

  const pagePath = () => location.hash.startsWith("#/") ? location.hash.slice(1) : entryPath;

  function updateCookies(response) {
    const headers = response.headers.getSetCookie?.() ?? [];
    const values = headers.length ? headers : (response.headers.get("set-cookie") ?? "").split(/,\s*(?=__Host-)/);
    let changed = false;
    for (const value of values) {
      const [, name, token] = /^(__Host-pps-[\w-]+)=([\da-f]*)(?:;|$)/.exec(value) ?? [];
      if (name && (cookies[name] ?? "") !== token) {
        if (token) cookies[name] = token;
        else delete cookies[name];
        changed = true;
      }
    }
    return changed;
  }

  function render(content, path) {
    const page = parser.parseFromString(content, "text/html");
    for (const link of page.body.querySelectorAll('a[href^="/"]:not([href^="//"])')) {
      link.href = `#${link.getAttribute("href")}`;
    }
    const issuedUrl = page.querySelector("#issued-url");
    if (issuedUrl) issuedUrl.textContent = new URL("#/sign-in/", location.href).href;
    document.title = page.title;
    document.body.replaceChildren(...page.body.childNodes);
    if (!storage || path === "/sign-in/") renderProgressControls();
    const menu = document.querySelector(".cabin-menu");
    if (menu) {
      menu.open = !matchMedia("(max-width: 760px)").matches;
      const navPath = path.startsWith("/workflow/") && menu.querySelector('[href="#/employee/checklist/"]') ? "/employee/checklist/"
        : path.startsWith("/staff/route/") ? "/staff/" : path === "/department/" && menu.querySelector('[href="#/employee/checklist/"]') ? "/visits/" : path;
      for (const link of menu.querySelectorAll("nav a")) {
        if (link.getAttribute("href") === "#" + navPath) link.setAttribute("aria-current", "page");
      }
    }
    renderedPath = path;
    initializePageControls();
    const selectedResult = document.querySelector("[data-archived-row], [data-analytics-selection]");
    if (selectedResult) {
      selectedResult.focus({ preventScroll: true });
      selectedResult.scrollIntoView({ block: selectedResult.hasAttribute("data-archived-row") ? "center" : "start", inline: "nearest" });
    } else {
      window.scrollTo(0, 0);
    }
  }

  function renderProgressControls() {
    const panel = document.createElement(storage ? "details" : "section");
    panel.className = "panel form-panel";
    panel.id = "progress-tools";
    if (storage) {
      const summary = document.createElement("summary");
      summary.textContent = "Резервная копия прогресса";
      panel.append(summary);
    } else {
      const notice = document.createElement("p");
      notice.setAttribute("role", "status");
      notice.textContent = "Автосохранение в этом браузере недоступно. Скачайте файл прогресса перед закрытием страницы. Его можно загрузить при следующем входе.";
      panel.append(notice);
    }
    const actions = document.createElement("div");
    actions.className = "actions";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "button button-outline";
    save.textContent = "Скачать прогресс";
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "button button-outline";
    restore.textContent = "Восстановить из файла";
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".json,application/json";
    picker.hidden = true;
    const feedback = document.createElement("p");
    feedback.id = "progress-feedback";
    feedback.setAttribute("role", "status");
    feedback.className = "help";
    feedback.hidden = true;
    const show = message => {
      feedback.textContent = message;
      feedback.hidden = false;
    };
    save.addEventListener("click", async () => {
      if (busy) return;
      try {
        await download(new Response(exportProgress(database, cookies), { headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="onboarding-progress.json"',
        } }));
      } catch {
        show("Не удалось скачать файл прогресса. Повторите попытку.");
      }
    });
    restore.addEventListener("click", () => { if (!busy) picker.click(); });
    picker.addEventListener("change", async () => {
      const file = picker.files[0];
      picker.value = "";
      if (!file || busy) return;
      busy = true;
      let imported;
      let applied = false;
      try {
        imported = importProgress(SQL, await file.text());
        const currentRoutes = database.exec("SELECT 1 FROM accounts WHERE role='employee' LIMIT 1").length;
        if (currentRoutes && !confirm("Файл заменит прогресс в этом браузере. Восстановить его?")) return;
        database.close();
        database = imported.database;
        cookies = imported.cookies;
        applied = true;
        await saveCurrentSnapshot();
      } catch {
        show("Не удалось восстановить прогресс. Выберите файл onboarding-progress.json, скачанный с сайта.");
      } finally {
        if (!applied) imported?.database.close();
        busy = false;
      }
      if (applied) {
        await navigate("/sign-in/", { navigation: "replace" });
        const status = document.querySelector("#progress-feedback");
        if (status) {
          if (status.closest("details")) status.closest("details").open = true;
          status.textContent = "Прогресс восстановлен. Войдите в нужный кабинет.";
          status.hidden = false;
        }
      }
    });
    actions.append(save, restore, picker);
    panel.append(actions, feedback);
    if (!storage) document.querySelector("#main").prepend(panel);
    else document.querySelector("#main").append(panel);
  }

  async function download(response) {
    const disposition = response.headers.get("Content-Disposition");
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const filename = encoded ? decodeURIComponent(encoded) : /filename="([^"]+)"/i.exec(disposition)?.[1];
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename ?? "document";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function openBackup() {
    const marker = backupKey + ":probe";
    localStorage.setItem(marker, "1");
    localStorage.removeItem(marker);
    return {
      kind: "local",
      async load() {
        const saved = JSON.parse(localStorage.getItem(backupKey) ?? "null");
        return saved && { ...saved, data: decodeProgressData(saved.data) };
      },
      async save(snapshot) {
        localStorage.setItem(backupKey, JSON.stringify({ ...snapshot, data: encodeProgressData(snapshot.data) }));
      },
    };
  }

  async function openCacheBackup() {
    const cache = await caches.open(backupKey);
    const key = new URL("?" + new URLSearchParams({ cache: "onboarding-progress" }), location.href);
    key.hash = "";
    return {
      kind: "cache",
      async load() {
        const response = await cache.match(key.href);
        if (!response) return null;
        return {
          data: new Uint8Array(await response.arrayBuffer()),
          cookies: JSON.parse(response.headers.get("X-Onboarding-Cookies") ?? "{}"),
          savedAt: Number(response.headers.get("X-Onboarding-Saved-At") ?? 0),
        };
      },
      async save(snapshot) {
        await cache.put(key.href, new Response(snapshot.data, { headers: {
          "X-Onboarding-Cookies": JSON.stringify(snapshot.cookies),
          "X-Onboarding-Saved-At": String(snapshot.savedAt),
        } }));
      },
    };
  }

  async function saveCurrentSnapshot() {
    if (!storage) return;
    const snapshot = { data: database.export(), cookies, savedAt: Date.now() };
    while (storage) {
      try {
        await storage.save(snapshot);
        break;
      } catch (error) {
        await useBackup(error);
      }
    }
  }

  async function loadDatabase() {
    if (!storage) return;
    try {
      const snapshot = await storage.load();
      if (!snapshot && database) {
        database.needsSave = true;
        return;
      }
      const loaded = openBrowserDatabase(SQL, snapshot?.data);
      database?.close();
      database = loaded;
      cookies = snapshot?.cookies ?? {};
    } catch (error) {
      await useBackup(error);
      if (database) database.needsSave = true;
      else if (storage) await loadDatabase();
    }
  }

  async function dispatch(path, method, data, navigation) {
    await loadDatabase();
    database ??= openBrowserDatabase(SQL);
    const bindings = browserBindings(database);
    let sessionChanged = false;
    for (let redirectCount = 0; redirectCount < 8; redirectCount++) {
      const headers = { Cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") };
      if (method === "POST") headers.Origin = virtualOrigin;
      const url = new URL(path, virtualOrigin);
      if (url.origin !== virtualOrigin) throw new Error("Unexpected route origin");
      const request = new Request(url, { method, body: data });
      const localHeaders = new Headers(request.headers);
      for (const [name, value] of Object.entries(headers)) localHeaders.set(name, value);
      Object.defineProperty(request, "headers", { value: localHeaders });
      const response = await worker.fetch(request, bindings.env);
      sessionChanged = updateCookies(response) || sessionChanged;
      const next = response.headers.get("Location");
      if (response.status === 303 && next) {
        path = next;
        method = "GET";
        data = undefined;
        continue;
      }
      if (bindings.changed() || sessionChanged) await saveCurrentSnapshot();
      if (response.headers.has("Content-Disposition")) return download(response);
      const content = await response.text();
      const urlHash = `#${path}`;
      if (location.hash !== urlHash) {
        const update = navigation === "push" ? "pushState" : "replaceState";
        history[update](null, "", urlHash);
      }
      render(content, path);
      return;
    }
    throw new Error("Too many redirects");
  }

  async function useBackup(error) {
    console.warn("Browser storage error", error);
    const failed = storage?.kind;
    storage?.close?.();
    storage = undefined;
    if (failed === "cache") return;
    if (failed !== "local") {
      try {
        storage = openBackup();
        return;
      } catch (backupError) {
        console.warn("Local backup storage unavailable", backupError);
      }
    }
    try {
      storage = await openCacheBackup();
    } catch (backupError) {
      console.warn("Browser cache storage unavailable", backupError);
    }
  }

  async function navigate(path, { method = "GET", data, navigation = "push" } = {}) {
    if (busy) return;
    busy = true;
    document.body.setAttribute("aria-busy", "true");
    try {
      const run = () => dispatch(path, method, data, navigation);
      if (navigator.locks && storage) {
        let entered = false;
        try {
          await navigator.locks.request(storageName, () => {
            entered = true;
            return run();
          });
        } catch (error) {
          if (entered) throw error;
          console.warn("Browser locks unavailable", error);
          await run();
        }
      } else {
        await run();
      }
    } catch (error) {
      console.error("HTML demo navigation failed", error);
      const notice = document.createElement("p");
      notice.className = "html-demo-info";
      notice.setAttribute("role", "alert");
      notice.textContent = "Действие не удалось завершить. Обновите страницу и попробуйте ещё раз.";
      const startup = document.querySelector("#app-startup [role='status']");
      if (startup) {
        startup.textContent = "Демо не удалось открыть.";
        const retry = new URL(location.href);
        retry.searchParams.delete("temporary");
        retry.hash = "#/demo/";
        const link = document.createElement("a");
        link.href = retry.href;
        link.textContent = "Открыть страницу входа снова";
        startup.after(link);
      } else {
        document.body.prepend(notice);
      }
    } finally {
      busy = false;
      document.body.removeAttribute("aria-busy");
    }
  }

  document.addEventListener("submit", event => {
    const form = event.target;
    const action = form.getAttribute("action");
    if (!action?.startsWith("/")) return;
    event.preventDefault();
    const values = new FormData(form, event.submitter);
    if (form.method === "get") {
      const url = new URL(action, virtualOrigin);
      url.search = new URLSearchParams(values).toString();
      navigate(url.pathname + url.search);
      return;
    }
    navigate(action, {
      method: "POST",
      data: form.enctype === "multipart/form-data" ? values : new URLSearchParams(values),
    });
  });

  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const href = link.getAttribute("href");
    if (href.startsWith("#/")) navigate(href.slice(1));
    else document.getElementById(href.slice(1))?.scrollIntoView();
  });

  window.addEventListener("hashchange", () => {
    if (pagePath() !== renderedPath) navigate(pagePath(), { navigation: "replace" });
  });

  async function start() {
    SQL = await initSqlJs({ wasmBinary: Uint8Array.from(atob(databaseBinary), char => char.charCodeAt(0)) });
    const url = new URL(location.href);
    if (url.searchParams.has("temporary")) {
      url.searchParams.delete("temporary");
      history.replaceState(history.state, "", url);
    }
    let savedAt = -1;
    try {
      if (localStorage.getItem(backupKey) !== null) {
        const local = openBackup();
        const snapshot = await local.load();
        if (snapshot) {
          storage = local;
          savedAt = snapshot.savedAt ?? 0;
        }
      }
    } catch (error) {
      console.warn("Local backup storage unavailable", error);
    }
    try {
      const cache = await openCacheBackup();
      const snapshot = await cache.load();
      if (snapshot && snapshot.savedAt > savedAt) storage = cache;
    } catch (error) {
      console.warn("Browser cache storage unavailable", error);
    }
    if (!storage) {
      try {
        const primary = await openBrowserStorage(storageName);
        storage = {
          kind: "indexeddb",
          load: () => loadSnapshot(primary),
          save: snapshot => saveSnapshot(primary, snapshot),
          close: () => primary.close(),
        };
      } catch (error) {
        await useBackup(error);
      }
    }
    await navigate(pagePath(), { navigation: "replace" });
  }

  start().catch(error => {
    console.error("HTML demo startup failed", error);
    document.querySelector("#app-startup [role='status']").textContent =
      "Демо не загрузилось. Откройте index.html в актуальном Chrome, Edge или Firefox.";
  });
})();
