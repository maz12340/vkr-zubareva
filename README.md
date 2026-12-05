# ВКР Зубарева. Ритм

Веб-приложение для онбординга сотрудников ИТ-подразделения. Серверное приложение в `server/` работает на Django и PostgreSQL. Автономный `index.html` можно открыть в браузере для показа ранее проверенного демонстрационного сценария.

## Запуск с Docker Desktop

Запустите Docker Desktop, откройте терминал в папке репозитория и выполните:

```sh
docker compose --env-file .env.example up --build -d
```

Дождитесь окончания миграций, затем откройте [Ритм](http://127.0.0.1:8000/login/). Данные сохраняются в томе PostgreSQL. Если порт 8000 занят другим приложением, измените `RITM_PORT` в отдельной копии файла `.env.example` и передайте её через `--env-file`.

| Логин | Роль |
|---|---|
| `hr` | Кадровая служба |
| `manager` | Руководитель |
| `it` | ИТ-специалист |
| `employee` | Новый сотрудник |
| `demo-admin` | Администратор, вход через `/admin/` |

Пароль этих демонстрационных аккаунтов: `StartDemo2026!`. Дополнительные новички: `employee2`, `employee3`, `employee4`. Используйте вымышленные данные.

Для показа войдите как HR, создайте карточку и выберите опубликованный «Стандартный онбординг ИТ». Проверьте появление пяти задач, повторно дополните план и перенесите дату выхода. Затем войдите как исполнитель, обновите статус своей задачи и откройте отчёт от имени HR.

```sh
docker compose --env-file .env.example exec web python manage.py test portal
docker compose --env-file .env.example logs web --tail 30
docker compose --env-file .env.example stop
```

Для установки с собственными пользователями скопируйте `.env.example` в `.env`, установите `DJANGO_DEMO_MODE=0`, укажите собственные случайные секрет и пароль БД и запускайте без параметра `--env-file .env.example`. Используйте отдельную пустую БД. Подготовьте роли через `docker compose exec web python manage.py init_roles`. Создайте администратора через `docker compose exec web python manage.py createsuperuser`. В административной панели создайте подразделение и назначьте каждому пользователю одну группу из `hr`, `manager`, `it`, `employee`.

Для разработки без Docker можно установить зависимости из `server/requirements.txt` в виртуальное окружение и выполнить в `server/` команды `python manage.py migrate`, `python manage.py init_roles`, `python manage.py createsuperuser`, `python manage.py collectstatic --noinput` и `python manage.py runserver`. Без параметров PostgreSQL используется SQLite. Для демоданных запустите `python manage.py seed_demo` при `DJANGO_DEMO_MODE=1`.

## Документация

- [Проект и руководство](docs/project.md)
- [Схема PostgreSQL, только DDL](docs/schema-postgresql.sql)
- [ER-модель](docs/models/er.svg), [компоненты](docs/models/architecture.svg), [формирование плана](docs/models/sequence.svg)
- [BPMN As-Is](docs/models/as-is.bpmn), [BPMN To-Be](docs/models/to-be.bpmn), [BPMN обработки исключений](docs/models/exceptions.bpmn)
