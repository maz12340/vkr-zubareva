# Сборка демо

Из каталога `public-demo`:

```sh
npm ci
npm run build:html
```

Сборка создаёт `dist-html/index.html`. Для GitHub Pages файл публикуется в корне ветки `gh-pages`. [Просмотр и учебный вход](../README.md).

## Worker

Cloudflare Worker использует D1 для учётных записей, сеансов и маршрутов, а закрытый бакет R2 с привязкой `FILES` — для вложений. Миграции находятся в `drizzle/`.

Скопируйте `.openai/hosting.example.json` в `.openai/hosting.json` и задайте идентификатор проекта Sites.

```sh
node worker/build.mjs
node worker/test.mjs
```

Для публикации через Sites упакуйте `.openai`, `dist` и `drizzle`. Секрет `HR_PASSWORD_HASH` для учётной записи `kadry-demo` хранится в настройках развёртывания. Формат — `hex(salt):hex(PBKDF2-SHA256)`, 100 000 итераций, 32 байта результата.

Обновление справочника из Django — `python worker/export_checklists.py ../prototype-pps`.

[Протокол функционального тестирования](ACCEPTANCE.md).
