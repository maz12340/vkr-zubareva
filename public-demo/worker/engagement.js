const employeeLinks = [
  ["/employee/welcome/", "Первый день"], ["/employee/checklist/", "Мой чек-лист"], ["/employee/history/", "История"],
  ["/employee/resources/", "Бланки и контакты"], ["/visits/", "Визиты"], ["/department/", "Онлайн-встречи"],
];
const configuredLinks = [
  ["/staff/duties/", "Ответственные"], ["/staff/directory/", "Справочник"],
  ["/staff/templates/", "Комплекты документов"], ["/staff/categories/", "Категории приёма"],
];
function cabinLinks(account) {
  if (account.role === "employee") return employeeLinks;
  if (staffOnly(account)) return [["/staff/", "Сотрудники"], ["/staff/analytics/", "Аналитика"], ["/visits/", "Визиты и пропуска"], ["/department/", "Кафедры и встречи"], ...configuredLinks];
  if (account.duty === "department") return [["/department/", "Кафедра и встречи"]];
  if (account.duty === "admin") return [["/demo-admin/", "Администрирование"], ...configuredLinks];
  return [["/duties/", "Задачи подразделения"], ...(account.duty === "guard" ? [["/visits/", "Пропуска"]] : [])];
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

async function analytics(request, env, account, exportMode) {
  const [roster, statusesByStage] = await Promise.all([
    env.DB.prepare(`SELECT a.id, a.full_name, a.department, a.due_date,
      COUNT(t.position) AS total, SUM(CASE WHEN t.status IN ('done','skipped') THEN 1 ELSE 0 END) AS closed,
      SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) AS done,
      SUM(CASE WHEN t.status <> 'skipped' THEN 1 ELSE 0 END) AS applicable
      FROM accounts a JOIN onboarding_tasks t ON t.employee_id=a.id
      WHERE a.issued_by=? AND a.role='employee' GROUP BY a.id ORDER BY a.created_at DESC`).bind(account.id).all(),
    env.DB.prepare(`SELECT t.position, t.status, COUNT(*) AS quantity,
      SUM(CASE WHEN a.due_date <> '' AND a.due_date < ? AND t.status NOT IN ('done','skipped') THEN 1 ELSE 0 END) AS overdue
      FROM onboarding_tasks t JOIN accounts a ON a.id=t.employee_id
      WHERE a.issued_by=? AND a.role='employee' GROUP BY t.position,t.status`).bind(moscowDay(), account.id).all(),
  ]);
  const isComplete = row => row.closed === row.total;
  const isOverdue = row => !isComplete(row) && row.due_date && row.due_date < moscowDay();
  const people = roster.results;
  const done = people.filter(isComplete).length;
  const overdue = people.filter(isOverdue);
  const completedTasks = people.reduce((sum, row) => sum + row.done, 0);
  const applicable = people.reduce((sum, row) => sum + row.applicable, 0);
  const stageRows = routes.tasks.faculty.map(task => ({
    ...task, late: statusesByStage.results.filter(row => row.position === task.position).reduce((sum, row) => sum + row.overdue, 0), counts: Object.fromEntries(statusesByStage.results.filter(row => row.position === task.position).map(row => [row.status, row.quantity])),
  }));
  const statusPairs = Object.entries(routes.statuses);
  if (exportMode) return reportCsv("onboarding-analytics.csv", [
    ["Сотрудник", "Подразделение", "Срок", "Выполнено", "Обязательных этапов", "Статус"],
    ...people.map(row => [row.full_name, row.department, row.due_date, row.done, row.applicable, isComplete(row) ? "Завершён" : isOverdue(row) ? "Просрочен" : "В работе"]),
    [], ["Этап", ...statusPairs.map(([, title]) => title), "Просрочено"],
    ...stageRows.map(stage => [stage.title, ...statusPairs.map(([code]) => stage.counts[code] ?? 0), stage.late]),
  ]);
  return page("Аналитика", `${sectionHeader("Аналитика оформления", "Маршруты сотрудников, просрочки и распределение задач по статусам.")}
<div class="analytics-grid">${[["Сотрудников", people.length], ["Завершили оформление", done], ["В работе", people.length - done], ["Просрочено", overdue.length]].map(([label, count]) => `<div class="panel form-panel"><p class="eyebrow">${label}</p><div class="metric"><strong>${count}</strong></div></div>`).join("")}</div>
<div class="stack"><section class="panel form-panel"><h2>Общий прогресс</h2><p>${completedTasks} из ${applicable} обязательных этапов выполнено</p><progress aria-label="Общий прогресс" max="${applicable || 1}" value="${completedTasks}"></progress><p><a class="button button-outline" href="/staff/analytics/export/">Скачать отчёт CSV</a></p></section>
<section class="panel form-panel"><h2>Просроченные маршруты</h2>${overdue.length ? `<ul class="staff-tasks">${overdue.map(row => `<li><a href="/staff/route/${row.id}/">${html(row.full_name)}</a> · срок ${html(businessDay(row.due_date))} <small class="muted">${row.done} из ${row.applicable}</small></li>`).join("")}</ul>` : '<p class="muted">Просроченных маршрутов нет.</p>'}</section>
<section class="panel form-panel"><h2>Состояние этапов</h2><div class="table-wrap"><table><thead><tr><th scope="col">Этап</th>${statusPairs.map(([, label]) => `<th scope="col">${html(label)}</th>`).join("")}<th scope="col">Просрочено</th></tr></thead><tbody>${stageRows.map(stage => `<tr><th scope="row">${html(stage.title)}</th>${statusPairs.map(([code]) => `<td>${stage.counts[code] ?? 0}</td>`).join("")}<td>${stage.late}</td></tr>`).join("")}</tbody></table></div></section></div>`, { account });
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
    filter = "owner.issued_by = ? AND e.position = ? AND e.action = 'ready' AND (e.position <> 2 OR owner.sex = 'M')";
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
    const guard = account.duty === "guard";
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
    } else if (action === "pass" && guard && slot.state === "accepted" && slot.pass_status === "pending") {
      state = "accepted"; pass = "issued"; target = candidate; notification = "Разовый пропуск для визита оформлен";
    } else {
      return problem("Действие недоступно", "Статус изменился или у роли нет нужных прав.", 409, account);
    }
    const match = [slot.id, slot.state, slot.pass_status];
    const result = await db.batch([
      db.prepare(`INSERT INTO engagement_notices(account_id,title,href,created_at)
        SELECT ?,?,'/visits/',? FROM visit_slots WHERE ${conditions}`).bind(target, notification, now, ...match),
      ...(action === "accept" && pass === "pending" ? [db.prepare(`INSERT INTO engagement_notices(account_id,title,href,created_at)
        SELECT a.id,?,'/visits/',? FROM accounts a WHERE a.issued_by=? AND a.duty='guard'
        AND EXISTS (SELECT 1 FROM visit_slots WHERE ${conditions})`).bind("Новая заявка на разовый пропуск", now, scope, ...match)] : []),
      db.prepare(`UPDATE visit_slots SET state=?,pass_status=?,employee_id=? WHERE ${conditions}`).bind(state, pass, candidate, ...match),
    ]);
    return result.at(-1).meta.changes ? redirect("/visits/") : problem("Время уже занято", "Обновите список визитов.", 409, account);
  }

  const parameters = isEmployee ? [scope, account.id, now] : [scope];
  const scoped = isEmployee ? "v.owner_id=? AND (v.employee_id=? OR (v.starts_at>? AND v.state='open'))"
    : account.duty === "guard" ? "v.owner_id=? AND v.state='accepted' AND v.pass_status IN ('pending','issued')"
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
    if (account.duty === "guard" && row.pass_status === "pending") controls.push(buttonForm("/visits/pass/", "Отметить пропуск оформленным", undefined, hidden));
    return `<article class="panel form-panel stack"><div><h2>${html(promptDate(row.starts_at))}</h2><p class="muted">${html(row.location)}${row.full_name && !isEmployee ? " · " + html(row.full_name) : ""}</p>
<p><span class="status status-${row.state === "accepted" ? "done" : row.state === "requested" ? "review" : "waiting"}">${html(visitStates[row.state])}</span>
${row.pass_status !== "none" ? `<span class="status status-ready">${html(passStates[row.pass_status])}</span>` : ""}</p></div>
<div class="actions">${controls.join("")}</div></article>`;
  }).join("");
  return page(account.duty === "guard" ? "Разовые пропуска" : "Визиты в УКО", `${sectionHeader(account.duty === "guard" ? "Разовые пропуска" : "Визиты в УКО", "Запись на приём и пропуск на конкретный визит. Кампусная карта оформляется отдельно.")}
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
  return page("Учебное направление", `${sectionHeader("Направление на предварительный медосмотр", "Учебный образец")}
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
  if (visit && (hr || employee || account.duty === "guard")) return visits(request, env, account, choice);
  if (meetings && (hr || employee || account.duty === "department")) return department(request, env, account, choice);
  if (path === "/employee/resources/" && employee) return resources(env, account);
  if (path === "/employee/referral/" && employee) return referral(env, account);
  return problem("Нет доступа", "Этот раздел доступен другой роли.", 403, account);
}
