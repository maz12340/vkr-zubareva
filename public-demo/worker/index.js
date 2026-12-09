/* The deployment build substitutes the route data and the two static assets. */
const routes = ROUTE_DATA;
const css = APP_CSS;
const copyScript = COPY_SCRIPT;

const hrLogin = "kadry-demo";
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
  const signOut = account ? '<form method="post" action="/sign-out/"><button class="button button-outline">Выйти</button></form>' : "";
  return new Response(`<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(title)} · Онбординг ППС</title><link rel="stylesheet" href="/static/intake/app.css"><script defer src="/static/intake/app.js"></script>
</head><body><a class="skip" href="#main">Перейти к содержимому</a>
<header class="topbar"><div class="topbar-inner">
<a class="brand" href="/sign-in/"><span class="brand-mark" aria-hidden="true">ФУ</span><span><strong>Онбординг ППС</strong><small>Финансовый университет</small></span></a>
${signOut}</div></header>
<main id="main" class="container ${layout}">${account?.demo_access && layout !== "login-layout" ? demoBanner(account) : ""}${content}</main></body></html>`, {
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

function field(name, label, { type = "text", autocomplete, min, max = 150, value = "" } = {}) {
  return `<div class="field"><label for="${name}">${label}</label>
<input id="${name}" name="${name}" type="${type}" value="${html(value)}" maxlength="${max}" ${min ? `minlength="${min}"` : ""} ${autocomplete ? `autocomplete="${autocomplete}"` : ""} required></div>`;
}

function loginPage(message, status = 200, username = "", headers) {
  return page("Вход", `<section class="intro"><h1>Оформление на работу</h1>
<p>Ваш персональный чек-лист, бланки университета и статусы оформления в одном кабинете.</p>
<div class="intro-path" aria-hidden="true"><span></span><i></i><span></span><i></i><span></span></div></section>
<section class="panel login-panel" aria-labelledby="login-title"><h2 id="login-title">Вход в систему</h2>
<p class="muted">Используйте логин и пароль, выданные кадровиком УКО.</p>
<p><a class="button button-outline full" href="/demo/">Посмотреть демо без входа</a></p>
<form action="/sign-in/" method="post" class="stack">${errorMessage(message)}
${field("username", "Логин", { autocomplete: "username", max: 64, value: username })}
${field("password", "Пароль", { type: "password", autocomplete: "current-password", max: 128 })}
<button class="button button-primary full">Войти</button></form></section>`, { layout: "login-layout", status, headers });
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

function staffPage(account, employees, filters) {
  const roster = employees.length ? `<div class="table-wrap"><table><thead><tr>
<th scope="col">Сотрудник</th><th scope="col">Категория</th><th scope="col">Логин</th><th scope="col">Комплект</th><th scope="col">Доступ</th>
</tr></thead><tbody>${employees.map(employee => `<tr>
<td><a href="/staff/route/${employee.id}/"><strong>${html(employee.full_name)}</strong></a><small>${html(employee.department)}</small></td>
<td>${html((account.category_labels ?? routes.labels)[employee.route_type])}</td><td><code>${html(employee.username)}</code></td>
<td><span class="status status-${html(employee.package_status)}">${html(routes.statuses[employee.package_status])}</span></td>
<td><span class="status status-${employee.must_change ? "waiting" : "done"}">${employee.must_change ? "Ожидает смены пароля" : "Пароль изменён"}</span></td>
</tr>`).join("")}</tbody></table></div>` : '<p class="empty muted">Сотрудников ещё нет. Создайте первый маршрут, чтобы выдать доступ.</p>';
  return page("Кабинет УКО", `${staffNavigation(account)}<div class="page-heading heading-action"><div>
<p class="kicker">Кабинет УКО</p><h1>Сотрудники</h1><p class="muted">Создавайте маршруты оформления и выдавайте доступ новым сотрудникам.</p></div>
<a class="button button-primary" href="/staff/new/">Создать сотрудника</a></div>
<section class="panel roster" aria-labelledby="roster-title"><div class="panel-heading"><h2 id="roster-title">Созданные маршруты</h2>
<form class="filter-form" action="/staff/" method="get">
<div class="field"><label for="filter_status">Статус комплекта</label><select id="filter_status" name="status">${options({
  ready: statuses.ready, review: statuses.review, returned: statuses.returned, done: statuses.done,
}, "Все статусы", filters.status)}</select></div>
<div class="field"><label for="filter_category">Категория</label><select id="filter_category" name="category">${options(account.category_labels ?? routes.labels, "Все категории", filters.category)}</select></div>
<button class="button button-outline">Применить</button></form></div>${roster}</section>`, { account });
}

function options(values, placeholder, selected) {
  return `<option value="">${placeholder}</option>` + Object.entries(values).map(([key, label]) =>
    `<option value="${html(key)}"${key === selected ? " selected" : ""}>${html(label)}</option>`).join("");
}

function newEmployeePage(account, values = {}, message, status = 200) {
  return page("Новый сотрудник", `<a class="back" href="/staff/">К сотрудникам</a>
<div class="page-heading"><p class="kicker">Кабинет УКО</p><h1>Новый сотрудник</h1>
<p class="muted">По этим данным система сформирует чек-лист и выдаст доступ к кабинету.</p></div>
<form action="/staff/new/" method="post" class="panel form-panel stack">${errorMessage(message)}
<input type="hidden" name="submission_id" value="${html(values.id ?? crypto.randomUUID())}">
${field("full_name", "Фамилия, имя и отчество", { value: values.fullName })}
${field("department", "Кафедра или подразделение", { value: values.department })}
<div class="field"><label for="route_type">Категория и основание приёма</label><select required name="route_type" id="route_type">
${options(account.category_labels ?? routes.labels, "Выберите категорию", values.routeType)}</select></div>
<div class="field"><label for="military">Воинский учёт</label><select required name="military" id="military">
${options({ yes: "Требуется", no: "Не требуется" }, "Выберите вариант", values.military)}</select></div>
<div class="field"><label for="due_date">Срок оформления (по необходимости)</label>
<input type="date" name="due_date" id="due_date" value="${html(values.dueDate)}"></div>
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

function checklistPage(account, tasks, locations) {
  const current = tasks.find(task => task.status === "ready");
  const required = tasks.filter(task => task.status !== "skipped");
  const completed = required.filter(task => task.status === "done").length;
  const finished = required.length > 0 && completed === required.length;
  return page("Мой чек-лист", `<div class="page-heading"><p class="kicker">Кабинет сотрудника</p><h1>Мой чек-лист</h1>
<p class="muted">${html(account.full_name)} · ${html(account.department)}</p>
<p><a href="/employee/history/">История маршрута</a></p></div>
<div class="checklist-layout"><section class="panel task-panel" aria-labelledby="task-title">
<div class="panel-heading"><h2 id="task-title">Этапы оформления</h2></div><ol class="task-list">${tasks.map(task => {
    const resources = JSON.parse(task.resources);
    return `<li class="task-row${task === current ? " task-current" : ""}">
<span class="task-number" aria-hidden="true">${task.position}</span>
<div class="task-body"><h3><a href="${taskUrl(account, task.position)}">${html(task.title)}</a></h3>
${task.status !== "skipped" ? `<p>${html(task.description)}</p><p>${html(ownerLabel(task.position))}${locations[task.position]?.address ? " · " + html(locations[task.position].address) : ""}</p>` : ""}
${resources.length ? `<ul class="resource-list" aria-label="Бланки и ссылки">${resources.map(resource => `<li><a href="${html(resource.url)}">${html(resource.label)}</a></li>`).join("")}</ul>` : ""}
</div><div class="task-status"><span class="status status-${html(task.status)}">${html(routes.statuses[task.status])}</span></div></li>`;
  }).join("")}</ol></section>
<aside class="panel route-panel" aria-labelledby="progress-title"><h2 id="progress-title">Ваш маршрут</h2>
<p class="muted">${html((account.category_labels ?? routes.labels)[account.route_type])}</p>
<p class="progress-label"><strong>${completed} из ${required.length}</strong> этапов выполнено</p>
${finished ? '<p class="status status-done">Оформление завершено</p>' : ""}
${account.due_date ? `<p class="muted">Срок оформления — ${html(account.due_date.split("-").reverse().join("."))}${!finished && account.due_date < new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" }).format(new Date()) ? " · Просрочено" : ""}</p>` : ""}
<progress value="${completed}" max="${Math.max(required.length, 1)}" aria-label="Выполненные обязательные этапы"></progress>
${current ? `<div class="next-step"><h3>С чего начать</h3><p>${html(current.title)}</p></div>` : ""}</aside></div>`, { account });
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
    return loginPage("Введите логин и пароль.", 400);
  }
  if (username === "masha" && password === "1234") return startDemo(env, request);
  if (!(await checkLoginRate(env.DB, request))) {
    return loginPage("Слишком много попыток. Попробуйте через несколько минут.", 429, username, { "Retry-After": "600" });
  }
  let account = await env.DB.prepare("SELECT * FROM accounts WHERE username = ?").bind(username).first();
  const configured = /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(env.HR_PASSWORD_HASH ?? "");
  const usable = /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(account?.password_hash ?? "");
  const hash = username === hrLogin ? (configured ? env.HR_PASSWORD_HASH : dummyHash) : usable ? account.password_hash : dummyHash;
  if (!(await validPassword(password, hash)) || (username === hrLogin ? !configured : !usable)) {
    return loginPage("Неверный логин или пароль.", 401, username);
  }
  if (username === hrLogin && !account) {
    await env.DB.prepare(`INSERT INTO accounts (id, username, password_hash, role, created_at)
      VALUES (?, ?, ?, 'hr', ?) ON CONFLICT(username) DO NOTHING`)
      .bind(crypto.randomUUID(), hrLogin, hash, Date.now()).run();
    account = await env.DB.prepare("SELECT * FROM accounts WHERE username = ?").bind(username).first();
  }
  const oldToken = readToken(request);
  return redirect(landing(account), await startSession(env.DB, account, oldToken ? await digest(oldToken) : null));
}

async function issueEmployee(db, account, form, origin) {
  const values = {
    id: form.get("submission_id") ?? "",
    fullName: (form.get("full_name") ?? "").trim(),
    department: (form.get("department") ?? "").trim(),
    routeType: form.get("route_type") ?? "",
    military: form.get("military") ?? "",
    dueDate: form.get("due_date") ?? "",
  };
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(values.id)
    || !values.fullName || values.fullName.length > 150 || !values.department || values.department.length > 150
    || !Object.hasOwn(routes.labels, values.routeType) || !["yes", "no"].includes(values.military)
    || (values.dueDate && !validDay(values.dueDate))) {
    return newEmployeePage(account, values, "Проверьте поля и выберите параметры маршрута.", 400);
  }
  if (await db.prepare("SELECT id FROM accounts WHERE id = ?").bind(values.id).first()) return redirect("/staff/");

  const username = `fu-${values.id.replaceAll("-", "")}`;
  const password = randomHex(12);
  const tasks = routes.tasks[values.routeType];
  const spec = await savedSpec(db, account.id, values.routeType);
  const statements = [
    db.prepare(`INSERT INTO accounts
      (id, username, password_hash, role, must_change, full_name, department, route_type, issued_by, created_at, due_date, document_spec)
      VALUES (?, ?, ?, 'employee', 1, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(values.id, username, await passwordHash(password), values.fullName, values.department, values.routeType, account.id, Date.now(), values.dueDate, JSON.stringify(spec)),
    ...tasks.map(task => db.prepare("INSERT INTO onboarding_tasks (employee_id, position, title, description, status, resources) VALUES (?, ?, ?, ?, ?, ?)").bind(
      values.id, task.position, task.title, task.description,
      task.code === "military" && values.military === "no" ? "skipped" : task.status,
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
  }

  const demonstration = await demoHandle(request, env, url);
  if (demonstration) return demonstration;
  const workflow = await workflowHandle(request, env, url);
  if (workflow) return workflow;

  const allowed = {
    "/": "GET", "/login/": "GET", "/sign-in/": "GET POST", "/sign-out/": "POST",
    "/staff/": "GET", "/staff/new/": "GET POST",
    "/employee/checklist/": "GET", "/employee/password/": "GET POST",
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
  if (path === "/") return redirect(landing(account));
  if (path === "/sign-in/") return account ? redirect(landing(account)) : loginPage();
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
  if (path === "/staff/") {
    const requestedStatus = url.searchParams.get("status");
    const requestedCategory = url.searchParams.get("category");
    const status = ["ready", "review", "returned", "done"].includes(requestedStatus) ? requestedStatus : "";
    const category = Object.hasOwn(routes.labels, requestedCategory) ? requestedCategory : "";
    const { results } = await env.DB.prepare(`SELECT a.id, a.full_name, a.department, a.route_type, a.username, a.must_change, t.status AS package_status
      FROM accounts a JOIN onboarding_tasks t ON t.employee_id = a.id AND t.position = 1
      WHERE a.issued_by = ? AND a.role = 'employee' AND (? = '' OR t.status = ?) AND (? = '' OR a.route_type = ?)
      ORDER BY CASE t.status WHEN 'review' THEN 0 WHEN 'returned' THEN 1 ELSE 2 END, a.created_at DESC LIMIT 200`).bind(account.id, status, status, category, category).all();
    return staffPage({ ...account, category_labels: await categoryLabels(env.DB, account.id) }, results, { status, category });
  }
  if (path === "/staff/new/") {
    const staffAccount = { ...account, category_labels: await categoryLabels(env.DB, account.id) };
    return form ? issueEmployee(env.DB, staffAccount, form, url.origin) : newEmployeePage(staffAccount);
  }
  const [{ results }, locations] = await Promise.all([
    env.DB.prepare("SELECT * FROM onboarding_tasks WHERE employee_id = ? ORDER BY position").bind(account.id).all(),
    directoryFor(env.DB, account.issued_by),
  ]);
  return checklistPage({ ...account, category_labels: await categoryLabels(env.DB, account.issued_by) }, results, locations);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("Onboarding request failed", error.message);
      return problem("Сервис временно недоступен", "Обновите страницу через несколько секунд.", 503);
    }
  },
};
