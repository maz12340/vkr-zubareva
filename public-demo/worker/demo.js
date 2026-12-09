const demoCookie = "__Host-pps-demo";
const demoDays = 7;

function demoToken(request) {
  return (request.headers.get("Cookie") ?? "").match(/(?:^|;\s*)__Host-pps-demo=([a-f0-9]{64})(?:;|$)/)?.[1];
}

async function currentDemo(db, request) {
  const token = demoToken(request);
  return token ? db.prepare("SELECT * FROM demo_workspaces WHERE token_hash = ? AND expires_at > ?")
    .bind(await digest(token), Date.now()).first() : null;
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
  const [role, duty, name, department, category, supervisor] = fields;
  return db.prepare(`INSERT INTO accounts
    (id, username, password_hash, role, duty, full_name, department, route_type, issued_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, `demo-${id}`, "!demo", role, duty, name, department, category, supervisor, Date.now());
}

function demoRoute(db, id, category, needsMilitary) {
  return routes.tasks[category].map(task => db.prepare(`INSERT INTO onboarding_tasks
    (employee_id, position, title, description, status, resources) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(id, task.position, task.title, task.description, task.code === "military" && !needsMilitary ? "skipped" : task.status, JSON.stringify(task.resources)));
}

async function startDemo(env, request, destination = "/demo/", fresh = false) {
  const db = env.DB;
  let workspace = fresh ? null : await currentDemo(db, request);
  let token;
  if (!workspace) {
    if (!(await checkLoginRate(db, request))) return problem("Попробуйте чуть позже", "Слишком много попыток запуска демонстрации.", 429);
    token = randomHex(32);
    const owner = crypto.randomUUID();
    const example = crypto.randomUUID();
    const second = crypto.randomUUID();
    const roleEntries = [["admin", ["Администратор", 0]], ...Object.entries(staffDuties)];
    const seed = [
      demoAccount(db, owner, ["hr", "", "Мария Соколова", "УКО", "", null]),
      demoAccount(db, example, ["employee", "", "Анна Волкова", "Кафедра экономики", "faculty", owner]),
      demoAccount(db, second, ["employee", "", "Павел Морозов", "Научное подразделение", "research", owner]),
      db.prepare("INSERT INTO demo_workspaces VALUES (?, ?, ?, ?, ?)")
        .bind(owner, await digest(token), example, second, Date.now() + demoDays * 86400000),
      ...roleEntries.map(([role, [title]]) => demoAccount(db, crypto.randomUUID(), ["hr", role, title, title, "", owner])),
      ...demoRoute(db, example, "faculty", true),
      ...demoRoute(db, second, "research", false),
    ];
    await db.batch(seed);
    workspace = { owner_id: owner };
  }
  const previous = readToken(request);
  return demoRedirect(destination, await startSession(db, { id: workspace.owner_id, session_version: 0 }, previous ? await digest(previous) : null), token);
}

const demoRoles = {
  hr: "Кадровик УКО",
  employee: "Преподаватель",
  researcher: "Научный работник",
  admin: "Администратор",
  ...Object.fromEntries(Object.entries(staffDuties).map(([key, [title]]) => [key, title])),
};

function currentDemoRole(account, workspace) {
  if (account?.id === workspace.owner_id) return "hr";
  if (account?.id === workspace.example_id) return "employee";
  if (account?.id === workspace.second_id) return "researcher";
  if (account?.issued_by === workspace.owner_id) return account.duty;
  return "";
}

function demoRoleForm(role, label, active = false) {
  return `<form action="/demo/role/" method="post">
<input type="hidden" name="role" value="${html(role)}">
<button class="button ${active ? "button-primary" : "button-outline"}">${html(label)}</button></form>`;
}

function demoBanner(account) {
  return `<div class="demo-banner"><a href="/demo/">Демо-центр</a><span>Учебная роль — ${html(demoRoles[account.duty || (account.route_type === "research" ? "researcher" : account.role)])}</span>
<form action="/demo/role/" method="post"><label for="quick-role" class="sr-only">Переключить роль</label>
<select id="quick-role" name="role" required>${options(demoRoles, "Переключить роль", "")}</select>
<button class="button button-outline">Открыть</button></form></div>`;
}

function demoStageSummary(tasks, sample) {
  const required = tasks.filter(task => task.status !== "skipped");
  const done = required.filter(task => task.status === "done").length;
  return `<div class="demo-sample"><strong>${sample ? "Павел Морозов" : "Анна Волкова"}</strong>
<span>${sample ? "Научный работник · воинский учёт не требуется" : "Преподаватель · полный маршрут"}</span>
<progress max="${required.length || 1}" value="${done}" aria-label="Выполненные этапы"></progress>
<small>${done} из ${required.length} этапов выполнено</small>
${demoRoleForm(sample ? "researcher" : "employee", "Открыть чек-лист")}</div>`;
}

function demoHome(workspace, account, taskLists = []) {
  const displayAccount = workspace && currentDemoRole(account, workspace) ? account : null;
  const active = displayAccount ? currentDemoRole(account, workspace) : "";
  const login = '<a class="button button-outline" href="/sign-in/">Войти по логину</a>';
  const content = `<div class="page-heading"><p class="kicker">Прототип для ВКР</p><h1>Онбординг преподавателя</h1>
<p class="muted">Пройдите оформление от подачи документов до выдачи кампусной карты и оформления зарплаты.</p></div>
${workspace ? `<div class="demo-grid">
<section class="panel form-panel demo-steps"><h2>Сквозной сценарий</h2>
<ol><li><strong>Сотрудник отправляет комплект.</strong> Откройте чек-лист Анны, выберите «Заявление и комплект документов», заполните позиции учебными файлами и отправьте на проверку.</li>
<li><strong>Кадровик проверяет документы.</strong> Верните одну позицию с комментарием или сразу согласуйте комплект. Для повторной отправки переключитесь на сотрудника.</li>
<li><strong>Подразделения закрывают задачи.</strong> Подтвердите воинский учёт, медосмотр и четыре инструктажа. В кабинете УКО отметьте договор и приказ.</li>
<li><strong>Маршрут завершается.</strong> IT создаёт учётную запись, режим и охрана выдают карту, бухгалтерия подтверждает оформление зарплаты.</li></ol></section>
<section class="panel form-panel stack"><h2>Учебные маршруты</h2>
${demoStageSummary(taskLists[0], false)}${demoStageSummary(taskLists[1], true)}</section></div>
<section class="panel form-panel demo-roles"><h2>Кабинеты по ролям</h2><p class="muted">При переключении роли данные сохраняются. Каждый кабинет показывает свои задачи и действия.</p>
<div class="role-list">${Object.entries(demoRoles).map(([role, label]) => demoRoleForm(role, label, role === active)).join("")}</div></section>
<details class="demo-reset"><summary>Начать демонстрацию заново</summary><p>Откроется отдельный учебный сценарий с чистого листа.</p>
${buttonForm("/demo/restart/", "Открыть новый сценарий")}</details>` : `<div class="demo-grid">
<section class="intro"><h2>Полный процесс в одной демонстрации</h2>
<p>Два учебных маршрута и разные роли. Можно загрузить готовые тестовые документы, вернуть комплект и самостоятельно закрыть все этапы.</p>
<form action="/demo/start/" method="post"><button class="button button-primary">Начать без входа</button></form></section>
<section class="panel form-panel"><h2>Кабинеты</h2><ul class="demo-role-preview">${Object.values(demoRoles).map(role => `<li>${html(role)}</li>`).join("")}</ul>${login}</section></div>`}`;
  return page("Демонстрация", content, { account: displayAccount });
}

async function demoHandle(request, env, url) {
  const path = url.pathname;
  if (!["/demo/", "/demo/start/", "/demo/role/", "/demo/restart/"].includes(path)) return null;
  const method = path === "/demo/" ? "GET" : "POST";
  if (request.method !== method) return problem("Действие недоступно", "Откройте демо-центр.", 405);
  if (method === "POST" && request.headers.get("Origin") !== url.origin) {
    return problem("Запрос отклонён", "Повторите действие из демо-центра.", 403);
  }
  if (path === "/demo/start/" || path === "/demo/restart/") return startDemo(env, request, "/demo/", path.endsWith("restart/"));
  const workspace = await currentDemo(env.DB, request);
  if (path === "/demo/") {
    const account = workspace ? await sessionFor(env.DB, request) : null;
    const taskLists = workspace ? await Promise.all([workspace.example_id, workspace.second_id].map(async id =>
      (await env.DB.prepare("SELECT status FROM onboarding_tasks WHERE employee_id = ? ORDER BY position").bind(id).all()).results)) : [];
    return demoHome(workspace, account, taskLists);
  }
  if (!workspace) return redirect("/demo/");
  const role = (await readForm(request))?.get("role");
  if (!Object.hasOwn(demoRoles, role ?? "")) return redirect("/demo/");
  let target;
  if (["hr", "employee", "researcher"].includes(role)) {
    const id = { hr: workspace.owner_id, employee: workspace.example_id, researcher: workspace.second_id }[role];
    target = await env.DB.prepare("SELECT * FROM accounts WHERE id = ?").bind(id).first();
  } else {
    target = await env.DB.prepare("SELECT * FROM accounts WHERE issued_by = ? AND duty = ? ORDER BY created_at LIMIT 1")
      .bind(workspace.owner_id, role).first();
  }
  if (!target) return problem("Роль недоступна", "Запустите новый учебный сценарий.", 404);
  const old = readToken(request);
  return demoRedirect(landing(target), await startSession(env.DB, target, old ? await digest(old) : null));
}

function fixturePdf(slot) {
  const text = `BT /F1 18 Tf 48 770 Td (Onboarding demonstration - document ${slot + 1}) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${text.length} >>\nstream\n${text}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const xref = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, "0") + " 00000 n \n";
  });
  const start = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${xref.join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return encoder.encode(pdf);
}
