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
  const [role, duty, name, department, category, supervisor, sex = ""] = fields;
  return db.prepare(`INSERT INTO accounts
    (id, username, password_hash, role, duty, full_name, department, route_type, issued_by, created_at, start_date, sex)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
    .bind(id, `demo-${id}`, "!demo", role, duty, name, department, category, supervisor, Date.now(), role === "employee" ? moscowDay(new Date(Date.now() + 7 * 86400000)) : "", sex);
}

function demoRoute(db, id, category, needsMilitary) {
  return routes.tasks[category].map(task => db.prepare(`INSERT INTO onboarding_tasks
    (employee_id, position, title, description, status, resources) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, position) DO NOTHING`)
    .bind(id, task.position, task.title, task.description, task.code === "military" && !needsMilitary ? "skipped" : task.status, JSON.stringify(task.resources)));
}

async function startDemo(env, request, { employee = false, fresh = false, seedProgress = true } = {}) {
  const db = env.DB;
  const account = await sessionFor(db, request);
  if (account?.role === "employee") return demoEmployeeOnly(account);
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
      demoAccount(db, example, ["employee", "", demoProfiles[0].name, "Кафедра экономики", "faculty", owner, "M"]),
      demoAccount(db, second, ["employee", "", demoProfiles[1].name, "Научное подразделение", "research", owner, "M"]),
      db.prepare("INSERT INTO demo_workspaces (owner_id, token_hash, example_id, second_id, expires_at, seed_progress, preset_version) VALUES (?, ?, ?, ?, ?, ?, 1)")
        .bind(owner, await digest(token), example, second, Date.now() + demoDays * 86400000, Number(seedProgress)),
      ...roleEntries.map(([role, [title]]) => demoAccount(db, crypto.randomUUID(), ["hr", role, title, title, "", owner])),
      ...demoRoute(db, example, "faculty", true),
      ...demoRoute(db, second, "research", false),
    ];
    await db.batch(seed);
    workspace = { owner_id: owner, example_id: example, second_id: second, seed_progress: Number(seedProgress) };
  }
  const targetId = employee
    ? (await prepareDemoProfiles(env, workspace)).find(profile => profile.role === "teacher").id
    : workspace.owner_id;
  const previous = readToken(request);
  const session = await startSession(db, { id: targetId, session_version: 0 }, previous ? await digest(previous) : null);
  return demoRedirect(employee ? "/employee/checklist/" : "/demo/", session, token);
}

const demoProfiles = [
  { role: "employee", name: "Волков Андрей Сергеевич", category: "faculty", title: "Преподаватель", department: "Кафедра экономики", sex: "M", military: true },
  { role: "researcher", name: "Морозов Павел Викторович", category: "research", title: "Научный работник", department: "Научное подразделение", sex: "M" },
  { role: "office", name: "Белова Ирина Олеговна", category: "admin", title: "Административный сотрудник", department: "Административное подразделение", sex: "F" },
  { role: "teacher", name: "Смирнова Елена Андреевна", category: "teacher", title: "Педагогический работник", department: "Колледж", sex: "F" },
  { role: "support", name: "Кузнецова Анна Игоревна", category: "support", title: "Учебно-вспомогательный сотрудник", department: "Учебный отдел", sex: "F" },
  { role: "facultyExtra", name: "Захарова Ольга Михайловна", category: "faculty", title: "Преподаватель", department: "Кафедра управления", sex: "F" },
  { role: "facilities", name: "Орлов Дмитрий Алексеевич", category: "facilities", title: "Административно-хозяйственный сотрудник", department: "Хозяйственная служба", sex: "M", military: true },
];

const demoCompletedDuties = {
  employee: ["medical"],
  researcher: ["medical"],
  office: ["medical", "safety", "fire", "info", "civil", 8, 9, "it"],
};

const demoRoles = {
  hr: "Кадровик УКО",
  hrFacilities: "Кадровик УКО · хозяйственная служба",
  ...Object.fromEntries(demoProfiles.map(profile => [profile.role, profile.title])),
  admin: "Администратор",
  department: "Кафедра",
  ...Object.fromEntries(Object.entries(staffDuties).map(([key, [title]]) => [key, title])),
};

function currentDemoRole(account, workspace) {
  if (account?.id === workspace.owner_id) return "hr";
  if (account?.id === workspace.facilities_owner_id) return "hrFacilities";
  const profile = workspace.profiles.find(item => item.id === account?.id);
  if (profile) return profile.role;
  if (account && [workspace.owner_id, workspace.facilities_owner_id].includes(account.issued_by)) return account.duty;
  return "";
}

function quickEmployeeForm(buttonStyle = "button-primary") {
  return `<form action="/demo/start/" method="post">
<button class="button ${buttonStyle}">Попробовать без пароля</button></form>`;
}

function demoRoleForm(role, label, active = false, screen = "") {
  return `<form action="/demo/role/" method="post">
<input type="hidden" name="role" value="${html(role)}">${screen ? `<input type="hidden" name="screen" value="${html(screen)}">` : ""}
<button class="button ${active ? "button-primary" : "button-outline"}">${html(label)}</button></form>`;
}

function demoEmployeeOnly(account) {
  return problem("Кабинет сотрудника", "Чтобы открыть кабинет кадровика или подразделения, выйдите из кабинета сотрудника и войдите под учебной учётной записью команды.", 403, account);
}

function demoBanner(account) {
  if (account.role === "employee") return `<div class="demo-banner"><a href="/employee/checklist/">Мой маршрут</a><span>Учебная роль — сотрудник</span></div>`;
  return `<div class="demo-banner"><a href="/demo/">Демо-центр</a><span>Учебная роль — ${html(demoRoles[account.duty || (account.id === account.demo_facilities_owner ? "hrFacilities" : "hr")])}</span>
<form action="/demo/role/" method="post"><label for="quick-role" class="sr-only">Переключить роль</label>
<select id="quick-role" name="role" required>${options({ ...demoRoles, facultyExtra: demoProfiles.find(profile => profile.role === "facultyExtra").name }, "Переключить роль", "")}</select>
<button class="button button-outline">Открыть</button></form></div>`;
}


async function demoProfileId(workspace, profile) {
  if (profile.role === "employee") return workspace.example_id;
  if (profile.role === "researcher") return workspace.second_id;
  const key = (await digest(profile.role + ":" + workspace.owner_id)).slice(0, 32);
  return [key.slice(0, 8), key.slice(8, 12), key.slice(12, 16), key.slice(16, 20), key.slice(20)].join("-");
}

async function prepareDemoFacilitiesDesk(db, workspace) {
  if (workspace.facilities_owner_id) return;
  const ownerId = await demoProfileId(workspace, { role: "hrFacilities" });
  const employeeId = await demoProfileId(workspace, { role: "facilities" });
  const duties = await Promise.all(Object.entries(staffDuties).map(async ([duty, [title]]) =>
    demoAccount(db, await demoProfileId(workspace, { role: "facilities:" + duty }),
      ["hr", duty, title, title, "", ownerId])));
  await db.batch([
    demoAccount(db, ownerId, ["hr", "", "Наталья Ильина", "УКО · хозяйственная служба", "", null]),
    ...duties,
    db.prepare("UPDATE demo_workspaces SET facilities_owner_id=? WHERE owner_id=?").bind(ownerId, workspace.owner_id),
    db.prepare("UPDATE accounts SET issued_by=? WHERE id=? AND issued_by=?").bind(ownerId, employeeId, workspace.owner_id),
  ]);
  workspace.facilities_owner_id = ownerId;
}

async function prepareDemoProfiles(env, workspace) {
  const db = env.DB;
  await prepareDemoFacilitiesDesk(db, workspace);
  const owner = workspace.owner_id;
  const dutyRows = workspace.seed_progress
    ? (await db.prepare("SELECT id, duty FROM accounts WHERE issued_by=? AND role='hr'").bind(owner).all()).results
    : [];
  const actors = new Map(dutyRows.map(actor => [actor.duty, actor]));
  const hr = { id: owner };
  const legacyNames = ["Андрей Волков", "Павел Морозов", "Ирина Белова"];
  const profiles = [];
  for (const [index, profile] of demoProfiles.entries()) {
    const supervisor = profile.category === "facilities" ? workspace.facilities_owner_id : owner;
    const id = await demoProfileId(workspace, profile);
    let employee = await db.prepare("SELECT * FROM accounts WHERE id=?").bind(id).first();
    if (!employee) {
      await db.batch([
        demoAccount(db, id, ["employee", "", profile.name, profile.department, profile.category, supervisor, profile.sex]),
        ...demoRoute(db, id, profile.category, profile.sex === "M" && Boolean(profile.military)),
      ]);
    } else if (employee.full_name === legacyNames[index] || !employee.sex) {
      await db.prepare("UPDATE accounts SET full_name=CASE WHEN full_name=? THEN ? ELSE full_name END, sex=CASE WHEN sex='' THEN ? ELSE sex END WHERE id=?")
        .bind(legacyNames[index] ?? "", profile.name, profile.sex, id).run();
    }
    employee = await db.prepare("SELECT * FROM accounts WHERE id=?").bind(id).first();
    const preset = actors.size && demoCompletedDuties[profile.role];
    const untouched = preset && !employee.wizard_position && !(await db.prepare(`SELECT employee_id FROM workflow_events WHERE employee_id=?
      UNION ALL SELECT employee_id FROM file_versions WHERE employee_id=? LIMIT 1`).bind(id, id).first());
    if (untouched) {
      const task = await taskFor(db, id, 1);
      if (task.status === "ready" && await fillDemoFiles(env, employee, task)) {
        await changeTask(db, employee, employee, await taskFor(db, id, 1), "submit", "review");
        await changeTask(db, hr, employee, await taskFor(db, id, 1), "approve", "done");
        for (const step of preset) {
          const [actor, position] = Number.isInteger(step) ? [hr, step] : [actors.get(step), staffDuties[step][1]];
          const task = await taskFor(db, id, position);
          if (actor && task.status === "ready") await changeTask(db, actor, employee, task, "done", "done", "Учебная отметка");
        }
      }
    }
    profiles.push({ ...profile, id, name: employee.full_name, sex: employee.sex });
  }
  return profiles;
}

function demoStageSummary(profile, tasks) {
  const { count, done, percent } = routeProgress(tasks, true);
  const started = Boolean(done || tasks[0]?.wizard_position);
  return `<article class="panel form-panel demo-sample">
<p class="eyebrow">${html(demoRoles[profile.role])}</p><h3>${html(profile.name)}</h3>
<div class="demo-profile-meta"><p class="muted">${html(profile.department)}</p><p class="muted">Пол: ${profile.sex === "M" ? "Мужской" : "Женский"}</p><p class="muted demo-owner">Кадровик: ${profile.category === "facilities" ? "Наталья Ильина" : "Мария Соколова"}</p></div>
<div class="sample-progress"><strong>${percent}%</strong><span>${done} из ${count} этапов выполнено</span></div>
<progress max="100" value="${percent}" aria-label="Прогресс — ${profile.name}"></progress>
${demoRoleForm(profile.role, started ? "Продолжить маршрут" : "Начать маршрут", profile.role === "employee", started ? "steps" : "welcome")}
</article>`;
}

function demoHome(workspace, account, taskLists = []) {
  if (account?.role === "employee") return redirect("/employee/checklist/");
  if (workspace && !account?.demo_access) return page("Вход команды", `<section class="panel form-panel">
<h1>Кабинеты учебной команды</h1><p>Для доступа к маршрутам и подтверждениям войдите как кадровик демо.</p>
<p>Учебный логин <code>masha</code>, пароль <code>1234</code>.</p>
<div class="actions"><a class="button button-primary" href="/sign-in/">Войти как кадровик</a>
${quickEmployeeForm("button-outline")}</div></section>`, { layout: "narrow" });
  const displayAccount = workspace && currentDemoRole(account, workspace) ? account : null;
  const active = displayAccount ? currentDemoRole(account, workspace) : "";
  const content = `<section class="welcome-hero demo-hero"><div class="demo-hero-main">
<p class="kicker">Финансовый университет</p><h1>Онбординг сотрудника</h1>
<p>Персональный план оформления: документы, согласование, подготовка к первому дню и доступы для работы.</p>
${workspace ? '<a class="button button-primary" href="#demo-routes">Выбрать маршрут</a>' : `<div class="actions">
${quickEmployeeForm()}
<a class="button button-outline" href="/sign-in/">Войти по логину</a></div>`}</div>
<div class="welcome-date demo-hero-summary"><strong>${demoProfiles.length}</strong><span>учебных маршрутов</span></div></section>
${workspace ? `<section class="demo-routes" id="demo-routes"><div class="page-heading heading-action"><h2>Демонстрационные маршруты</h2>
${buttonForm("/demo/restart/", "Открыть новый сценарий", undefined, "", true)}</div>
<p class="muted demo-route-intro">Это общая витрина для защиты ВКР, а не рабочий реестр кадровика. В реальной работе общий обзор доступен руководителю УКО либо пользователю с соответствующими полномочиями. В каждом кадровом кабинете видны только закреплённые за ним сотрудники.</p>
${workspace.preset_version === 0 ? `<p class="muted">В браузере сохранён предыдущий набор. Нажмите «Открыть новый сценарий», чтобы загрузить семь актуальных маршрутов.</p><details class="demo-reset"><summary>Карточки предыдущего набора</summary>` : ""}${[false, true].map(facilities => `<div class="demo-desk"><div class="demo-desk-title"><h3>${facilities ? "УКО · административно-хозяйственный персонал" : "УКО · основной кадровый кабинет"}</h3><span class="muted">${facilities ? "Наталья Ильина" : "Мария Соколова"}</span></div><div class="demo-profile-grid">${workspace.profiles.map((profile, index) => (profile.category === "facilities") === facilities ? demoStageSummary(profile, taskLists[index]) : "").join("")}</div></div>`).join("")}${workspace.preset_version === 0 ? "</details>" : ""}</section>
<div class="demo-support-grid"><section class="panel form-panel demo-steps"><h2>Как сотрудник получает доступ</h2>
<p>После подтверждения кандидатуры, до официального трудоустройства, ответственный кадровик УКО создаёт карточку в пределах назначенных категорий. Система формирует маршрут и данные для входа. Кадровик передаёт ссылку, логин и временный пароль; сотрудник меняет пароль при первом входе и начинает оформление. Самостоятельная регистрация не предусмотрена.</p><h3>Как пройти сценарий</h3>
<ol><li>Открой маршрут с 0% и выбери «Подставить учебные документы» и отправь комплект.</li>
<li>Выйди из кабинета сотрудника. Войди с логином masha и паролем 1234, открой кабинет кадровика, указанного в карточке, и согласуй комплект или верни его с комментарием.</li>
<li>Переключайся между подразделениями и закрывай доступные задачи. В кабинете УКО отметь договор и приказ.</li></ol></section>
<section class="panel form-panel"><h2>Действия команды</h2><p class="muted">Выбери кабинет кадровика по карточке сотрудника. Кабинеты подразделений откроются для его группы оформления.</p>
${demoRoleForm("hr", "УКО · основной кабинет", active === "hr")}
${demoRoleForm("hrFacilities", "УКО · хозяйственная служба", active === "hrFacilities")}
<details class="demo-roles"><summary>Подразделения и администрирование</summary>
<div class="role-list">${Object.entries(demoRoles).filter(([role]) => !["hr", "hrFacilities", ...demoProfiles.map(profile => profile.role)].includes(role))
  .map(([role, label]) => demoRoleForm(role, label, role === active)).join("")}</div></details></section></div>
<details class="demo-reset"><summary>Начать демонстрацию заново</summary><p>Откроется новый учебный сценарий.</p>
${buttonForm("/demo/empty/", "Начать с нуля")}</details>` : `<div class="demo-profile-grid entry-profiles">
${demoProfiles.map(profile => `<section class="panel form-panel"><h2>${html(demoRoles[profile.role])}</h2>
<p class="muted">${html(profile.department)}</p><p class="muted">Пол: ${profile.sex === "M" ? "Мужской" : "Женский"}</p><p class="muted demo-owner">Кадровик: ${profile.category === "facilities" ? "Наталья Ильина" : "Мария Соколова"}</p><ul class="entry-stages">${phaseDefinitions(profile.category).map(phase => `<li>${html(phase.title)}</li>`).join("")}</ul></section>`).join("")}</div>`}`;
  return page("Демонстрация", content, { account: displayAccount });
}

async function demoHandle(request, env, url) {
  const path = url.pathname;
  if (!["/demo/", "/demo/start/", "/demo/role/", "/demo/restart/", "/demo/empty/"].includes(path)) return null;
  const method = path === "/demo/" ? "GET" : "POST";
  if (request.method !== method) return problem("Действие недоступно", "Откройте демо-центр.", 405);
  if (method === "POST" && request.headers.get("Origin") !== url.origin) {
    return problem("Запрос отклонён", "Повторите действие из демо-центра.", 403);
  }
  const workspace = await currentDemo(env.DB, request);
  const account = await sessionFor(env.DB, request);
  if (account?.role === "employee") return method === "GET" ? redirect("/employee/checklist/") : demoEmployeeOnly(account);
  if (path === "/demo/start/") {
    if (account) return redirect(landing(account));
    return startDemo(env, request, { employee: true });
  }
  if (method === "POST" && (!workspace || !account?.demo_access)) return redirect("/sign-in/");
  if (["/demo/restart/", "/demo/empty/"].includes(path)) {
    return startDemo(env, request, { fresh: true, seedProgress: path !== "/demo/empty/" });
  }
  if (workspace && account?.demo_access) workspace.profiles = await prepareDemoProfiles(env, workspace);
  if (path === "/demo/") {
    if (workspace && !account?.demo_access) return demoHome(workspace, account);
    const taskLists = workspace ? await Promise.all(workspace.profiles.map(async ({id}) =>
      (await env.DB.prepare(`SELECT t.position, t.status, a.wizard_position FROM onboarding_tasks t JOIN accounts a ON a.id = t.employee_id
        WHERE t.employee_id = ? ORDER BY t.position`).bind(id).all()).results)) : [];
    return demoHome(workspace, account, taskLists);
  }
  if (!workspace) return redirect("/demo/");
  const form = await readForm(request);
  const role = form?.get("role");
  if (!Object.hasOwn(demoRoles, role ?? "")) return redirect("/demo/");
  let target;
  const facilitiesDesk = [account.id, account.issued_by].includes(workspace.facilities_owner_id);
  const scope = facilitiesDesk ? workspace.facilities_owner_id : workspace.owner_id;
  if (["hr", "hrFacilities", ...demoProfiles.map(profile => profile.role)].includes(role)) {
    const id = role === "hr" ? workspace.owner_id : role === "hrFacilities" ? workspace.facilities_owner_id : workspace.profiles.find(profile => profile.role === role).id;
    target = await env.DB.prepare("SELECT * FROM accounts WHERE id = ?").bind(id).first();
  } else {
    if (role === "department") {
      const existing = await env.DB.prepare("SELECT id FROM accounts WHERE issued_by=? AND duty='department' AND department='Кафедра экономики' LIMIT 1")
        .bind(workspace.owner_id).first();
      if (!existing) {
        const key = (await digest("dept:" + workspace.owner_id)).slice(0,32);
        const id = [key.slice(0,8),key.slice(8,12),key.slice(12,16),key.slice(16,20),key.slice(20)].join("-");
        await demoAccount(env.DB, id, ["hr", "department", "Представитель кафедры", "Кафедра экономики", "", workspace.owner_id]).run();
      }
    }
    target = await env.DB.prepare("SELECT * FROM accounts WHERE issued_by = ? AND duty = ? ORDER BY created_at LIMIT 1")
      .bind(staffDuties[role] ? scope : workspace.owner_id, role).first();
  }
  if (!target) return problem("Роль недоступна", "Запустите новый учебный сценарий.", 404);
  const old = readToken(request);
  const screen = { welcome: "/employee/welcome/", steps: "/employee/steps/" };
  const requestedScreen = form.get("screen");
  const destination = target.role === "employee" && Object.hasOwn(screen, requestedScreen) ? screen[requestedScreen] : landing(target);
  return demoRedirect(destination, await startSession(env.DB, target, old ? await digest(old) : null));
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
