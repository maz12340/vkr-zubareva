# Онбординг сотрудников Финансового университета

[Открыть демо](https://maz12340.github.io/vkr-zubareva/) · [Скачать HTML-сайт](https://github.com/maz12340/vkr-zubareva/archive/refs/heads/gh-pages.zip)

- **Сотрудник** — кнопка «Попробовать без пароля» открывает учебный чек-лист.
- **Кадровик УКО** — вход `masha` / `1234`. Кнопка «Новый сотрудник» создаёт маршрут и выдаёт ссылку, логин и временный пароль.

Данные HTML-демо хранятся в браузере. Для локального просмотра распакуйте ZIP и откройте `index.html`. Если браузер ограничивает открытие файла, запустите в распакованной папке `python -m http.server 8000 --bind 127.0.0.1` и откройте [локальный сайт](http://127.0.0.1:8000/).

## Исходники и запуск

- [Сборка HTML и проверка Worker](public-demo/README.md)
- [Прототип Django](prototype-pps/README.md) · [Codespaces](https://codespaces.new/maz12340/vkr-zubareva?ref=prototype-pps), порт 3000
- [Сервер Django и PostgreSQL](server/) — `docker compose --env-file .env.example up --build --wait`. Откройте [раздел приёма](http://127.0.0.1:8000/hiring/). Учебный вход `hr` / `StartDemo2026!`. Проверка — `docker compose --env-file .env.example exec web python manage.py test hiring portal`.

## Документация

- [Процесс приёма и роли](docs/hiring-fu.md)
- [Архитектура и база данных](docs/project.md)
- [Модели BPMN](docs/models/)
- [Функциональные проверки](public-demo/ACCEPTANCE.md)
