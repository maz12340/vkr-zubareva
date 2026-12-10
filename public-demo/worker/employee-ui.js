const preparation = { id: "preparation", title: "До первого дня", positions: [1] };
const paperwork = { id: "paperwork", title: "Кадровое оформление", positions: [8, 9] };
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
  return employeePhases(account.route_type, tasks).flatMap(phase => phase.tasks);
}

function resumeTask(account, ordered) {
  const relevant = ordered.filter(task => task.status !== "skipped");
  return relevant.find(task => task.position === account.wizard_position)
    ?? relevant.find(task => task.status === "returned")
    ?? relevant.find(task => ["ready", "review"].includes(task.status))
    ?? relevant[0];
}

function employeeTaskQuery(db, id) {
  return db.prepare("SELECT position, status FROM onboarding_tasks WHERE employee_id = ? ORDER BY position").bind(id);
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
    footer: `<footer class="wizard-footer"><p class="muted">${hasNext ? "Переход сохраняет позицию. Выполнение подтверждает кадровик или ответственный за этап." : "Дальше — общий обзор с прогрессом по всем задачам."}</p>
<form action="${taskUrl(account, task.position)}navigate/" method="post" class="wizard-actions">
<button class="button button-outline" name="direction" value="back"${hasPrevious ? "" : ' aria-label="Назад к общему обзору"'}>Назад</button>
<button class="button button-primary" name="direction" value="next"${hasNext ? "" : ' aria-label="Продолжить к общему обзору"'}>Продолжить</button>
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

function phaseNavigation(phases, activeId, anchorPrefix = "") {
  const links = phases.map((phase, index) => {
    const { done, count } = routeProgress(phase.tasks);
    const finished = count > 0 && done === count;
    const active = phase.id === activeId;
    return `<li><a href="${anchorPrefix}#phase-${phase.id}"${active ? ' aria-current="step"' : ""} class="${finished ? "phase-done" : ""}">
      <span class="phase-number" aria-hidden="true">${finished ? "✓" : index + 1}</span>
      <span><strong>${html(phase.title)}</strong><small>${finished ? "Готово" : `${done} из ${count}`}</small></span></a></li>`;
  }).join("");
  return `<nav class="phase-nav" aria-label="Фазы персонального маршрута"><ol>${links}</ol></nav>`;
}

function employeeNavigation(path) {
  const links = [
    ["/employee/welcome/", "Первый день"], ["/employee/checklist/", "Мой чек-лист"], ["/employee/history/", "История"],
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
<div class="welcome-date"><span>Первый рабочий день</span><strong>${account.start_date ? html(businessDay(account.start_date)) : "Дата уточняется"}</strong>
<p>${account.start_date ? html(account.department) : "Кадровик сообщит дату выхода. Документы уже можно подготовить."}</p></div></section>
<div class="prep-grid">
<section class="panel form-panel"><h2>До выхода на работу</h2><ul class="prep-list">
<li><strong>Собери комплект</strong><span>В чек-листе есть нужные бланки, обязательные позиции и загрузка файлов.</span></li>
<li><strong>Следи за проверкой</strong><span>УКО согласует комплект или укажет, какие документы нужно исправить.</span></li>
<li><strong>Посмотри контакты</strong><span>После согласования появятся доступные задачи. В каждой карточке указан ответственный.</span></li></ul></section>
<section class="panel form-panel"><h2>Куда обратиться</h2>${locationInfo(1, location)}
<p><a href="/employee/checklist/">Посмотреть этапы и ответственных</a></p></section></div>`, { account });
}

function taskSummary(account, task, locations, current) {
  const assets = JSON.parse(task.resources);
  const detail = locations[task.position];
  return `<li class="task-row${task === current ? " task-current" : ""}" data-position="${task.position}">
<span class="task-mark task-mark-${html(task.status)}" aria-hidden="true">${task.status === "done" ? "✓" : task.status === "returned" ? "!" : ""}</span>
<div class="task-body"><h3><a href="${taskUrl(account, task.position)}">${html(task.title)}</a></h3>
<p class="task-owner">${html(ownerLabel(task.position))}${detail?.address && task.status !== "skipped" ? " · " + html(detail.address) : ""}</p>
${task === current ? `<p>${html(task.description)}</p>` : ""}
${assets.length && task === current ? `<details class="task-resources"><summary>Бланки и ссылки</summary><ul class="resource-list">${assets.map(asset => `<li><a href="${html(asset.url)}">${html(asset.label)}</a></li>`).join("")}</ul></details>` : ""}
</div><div class="task-status"><span class="status status-${html(task.status)}">${html(routes.statuses[task.status])}</span></div></li>`;
}

function checklistPage(account, tasks, locations) {
  const phases = employeePhases(account.route_type, tasks);
  const ordered = phases.flatMap(phase => phase.tasks);
  const current = ordered.find(task => task.status === "returned") ?? ordered.find(task => task.status === "ready");
  const review = ordered.find(task => task.status === "review");
  const indicated = current ?? review;
  const activePhase = phases.find(phase => phase.tasks.includes(indicated))?.id ?? "";
  const { count, done, percent } = routeProgress(tasks, account.demo_access);
  const finished = count > 0 && done === count;
  const saved = ordered.find(task => task.position === account.wizard_position);
  const resume = resumeTask(account, ordered);
  const stepButton = resume ? `<div class="overview-wizard"><a class="button button-primary" href="/employee/steps/">
${saved ? "Продолжить пошагово" : "Начать пошагово"}</a>
${saved && resume === saved ? `<span>Последний открытый этап: ${html(saved.title)}</span>` : ""}</div>` : "";
  const deadline = account.due_date ? `Срок оформления — ${businessDay(account.due_date)}${!finished && account.due_date < moscowDay() ? " · Просрочено" : ""}` : "";
  const next = current ? `<p class="eyebrow">${current.status === "returned" ? "Требуется исправление" : "Следующий шаг"}</p><h2>${html(current.title)}</h2>
<p class="muted">${done === 0 && current.position === 1 && current.status === "ready" ? "Оформление ещё не началось. Открой первый этап, скачай бланки и загрузи комплект." : html(current.description)}</p>
<a class="button button-outline" href="${taskUrl(account, current.position)}">${current.status === "returned" ? "Исправить документы" : current.position === 1 ? "Открыть документы" : "Перейти к этапу"}</a>`
    : review ? `<h2>Документы на проверке</h2><p class="muted">УКО проверяет комплект. Здесь появится решение или комментарий о том, что исправить.</p>
<a class="button button-outline" href="${taskUrl(account, review.position)}">Посмотреть отправленный комплект</a>`
    : finished ? '<h2>Оформление завершено</h2><p class="muted">Все обязательные этапы выполнены.</p><a class="button button-outline" href="/employee/history/">Открыть историю</a>'
      : '<h2>Пока нет доступных задач</h2><p class="muted">Новые этапы появятся после подтверждения предыдущих. Проверь историю маршрута.</p><a class="button button-outline" href="/employee/history/">Открыть историю</a>';
  return page("Мой чек-лист", `${employeeNavigation("/employee/checklist/")}
<div class="page-heading heading-action"><div><p class="kicker">Персональный маршрут</p><h1>Мой чек-лист</h1>
<p class="muted">${html(account.full_name)} · ${html(account.department)}</p></div><a class="button button-outline" href="/employee/welcome/">${account.start_date && account.start_date <= moscowDay() ? "Первый день" : "Подготовка к первому дню"}</a></div>
${stepButton}
<div class="route-overview"><section class="panel form-panel route-progress"><p class="eyebrow">Прогресс оформления</p>
<div class="metric"><strong>${percent}%</strong><span>${done} из ${count} этапов выполнено</span></div>
<progress max="100" value="${percent}" aria-label="Общий прогресс оформления"></progress>
${account.demo_access ? '<p class="muted">Процент учитывает вес подтверждённых этапов. Количество этапов показано отдельно.</p>' : ""}
<p class="muted">${html((account.category_labels ?? routes.labels)[account.route_type])}</p>
${deadline ? `<p class="muted">${html(deadline)}</p>` : ""}</section>
<section class="panel form-panel next-card">${next}</section></div>
${phaseNavigation(phases, activePhase)}
<div class="phase-sections">${phases.map(phase => {
    const progress = routeProgress(phase.tasks);
    return `<section class="panel task-panel phase-panel" id="phase-${phase.id}" aria-labelledby="heading-${phase.id}">
<div class="panel-heading phase-heading"><h2 id="heading-${phase.id}">${html(phase.title)}</h2><span>${progress.done} из ${progress.count} выполнено</span></div>
${phase.tasks.length ? `<ul class="task-list">${phase.tasks.map(task => taskSummary(account, task, locations, current)).join("")}</ul>` : '<p class="empty muted">Задачи для этой фазы ещё не назначены.</p>'}</section>`;
  }).join("")}</div>`, { account });
}
