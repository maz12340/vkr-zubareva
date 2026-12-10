# ВКР Зубарева.

Веб-приложение для приёма сотрудников в Финансовый университет и последующего онбординга в ИТ-подразделении. Серверное приложение в `server/` работает на Django и PostgreSQL. Приём административного, преподавательского, научного и педагогического персонала, включая внешнее совместительство, доступен в разделе «Приём в ФУ». Автономный `index.html` показывает ранее проверенный ИТ-сценарий.

## Запуск из GitHub

[Создать Codespace из ветки main](https://codespaces.new/maz12340/vkr-zubareva?ref=main). При запуске окружение автоматически поднимает Django и PostgreSQL и создаёт учебные карточки приёма в ФУ. Когда во вкладке **Ports** появится порт **8000**, откройте его и перейдите на `/hiring/`. Для входа используйте `hr` и пароль `StartDemo2026!`. Порт оставляйте в режиме **Private**.

Если запуск прервали, в терминале Codespace выполните `sh .devcontainer/start-ritm.sh`. Успешный запуск выведет ссылку на раздел приёма в ФУ.

## Запуск с Docker Desktop

Запустите Docker Desktop, откройте терминал в папке репозитория и выполните:

```sh
docker compose --env-file .env.example up --build --wait
```

Дождитесь окончания миграций, затем откройте [Приём в ФУ](http://127.0.0.1:8000/hiring/). Данные сохраняются в томе PostgreSQL. Если порт 8000 занят другим приложением, измените `RITM_PORT` в отдельной копии файла `.env.example` и передайте её через `--env-file`.

| Логин | Роль |
|---|---|
| `hr` | Управление кадрового обеспечения |
| `manager` | Руководитель или представитель кафедры |
| `umr` | Заместитель заведующего кафедрой по УМР |
| `it` | ИТ-поддержка |
| `labor`, `fire`, `infosec`, `civil` | Четыре кабинета инструктажей |
| `military` | Второй отдел |
| `guard` | Управление режима и охраны |
| `payroll` | Бухгалтерия |
| `employee` | Новый сотрудник |
| `demo-admin` | Администратор, вход через `/admin/` |

Пароль этих демонстрационных аккаунтов: `StartDemo2026!`. Дополнительные новички: `employee2`, `employee3`, `employee4`. Используйте вымышленные данные.

Для показа приёма в ФУ войдите как `hr` и откройте учебные карточки четырёх категорий. Войдите как `employee`, чтобы запросить визит для преподавателя. Под ролью УКО подтвердите визит и отметьте пропуск.

Для показа ИТ-онбординга войдите как HR, создайте карточку и выберите опубликованный «Стандартный онбординг ИТ». Проверьте появление пяти задач, повторно дополните план и перенесите дату выхода. Затем войдите как исполнитель, обновите статус своей задачи и откройте отчёт от имени HR.

```sh
docker compose --env-file .env.example exec web python manage.py test hiring portal
docker compose --env-file .env.example logs web --tail 30
docker compose --env-file .env.example stop
```

Для установки с собственными пользователями скопируйте `.env.example` в `.env`, установите `DJANGO_DEMO_MODE=0`, укажите собственные случайные секрет и пароль БД и запускайте без параметра `--env-file .env.example`. Используйте отдельную пустую БД. Подготовьте роли через `docker compose exec web python manage.py init_roles`. Создайте администратора через `docker compose exec web python manage.py createsuperuser`. В административной панели создайте подразделение и назначьте каждому пользователю одну группу из групп, созданных командой `init_roles`. Справочник кабинетов доступен в админ-панели.

Для разработки без Docker можно установить зависимости из `server/requirements.txt` в виртуальное окружение и выполнить в `server/` команды `python manage.py migrate`, `python manage.py init_roles`, `python manage.py createsuperuser`, `python manage.py collectstatic --noinput` и `python manage.py runserver`. Без параметров PostgreSQL используется SQLite. Для демоданных запустите последовательно `python manage.py seed_demo` и `python manage.py seed_hiring` при `DJANGO_DEMO_MODE=1`. Для учебных напоминаний выполните `python manage.py remind_hiring`.

## Документация

- [Маршрут приёма в Финансовый университет и роли](docs/hiring-fu.md)
- [Проект и руководство](docs/project.md)
- [Схема PostgreSQL, только DDL](docs/schema-postgresql.sql)
- [ER-модель](docs/models/er.svg), [компоненты](docs/models/architecture.svg), [формирование плана](docs/models/sequence.svg)

### BPMN приёма в Финансовый университет

- **AS-IS.** Путь сотрудника с самостоятельным поиском форм и кабинетов, бумажными отметками и повторными визитами. [Схема SVG](docs/models/fu-as-is.svg) · [Модель BPMN 2.0](docs/models/fu-as-is.bpmn)
- **TO-BE.** Путь сотрудника через единый каталог и личную карточку со сроками, записью в УКО и статусами. [Схема SVG](docs/models/fu-to-be.svg) · [Модель BPMN 2.0](docs/models/fu-to-be.bpmn)

Файлы SVG открываются в GitHub. [Сравнение маршрутов и разделы ТЗ](docs/hiring-fu.md#путь-сотрудника-в-схемах-bpmn). Чтобы редактировать модель, скачайте файл BPMN 2.0 и откройте его в редакторе BPMN.

### BPMN ИТ-онбординга

- ИТ-онбординг. [BPMN AS-IS](docs/models/as-is.bpmn), [BPMN TO-BE](docs/models/to-be.bpmn), [BPMN исключений](docs/models/exceptions.bpmn).
