const maxFileSize = 5 * 1024 * 1024;
const staffDuties = {
  military: ["Второй отдел", 2],
  medical: ["Медорганизация", 3],
  safety: ["Охрана труда", 4],
  fire: ["Пожарная безопасность", 5],
  info: ["Информационная безопасность", 6],
  civil: ["Гражданская оборона", 7],
  it: ["IT-поддержка", 10],
  guard: ["Управление режима и охраны", 11],
  payroll: ["Бухгалтерия", 12],
};
const demoRecordedDuties = new Set(["medical", "military"]);
const demoRecordedPositions = [...demoRecordedDuties].map(role => staffDuties[role][1]);
const owners = Object.fromEntries(Object.values(staffDuties).map(([label, position]) => [position, label]));
const ukoContact = "+7 (499) 943-93-52 (УКО)";
const defaultDirectory = {
  1: { contact: ukoContact, instructions: "Часы, адрес и кабинет указываются при подтверждении визита." },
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
const hasUploads = position => [1, 2, 4, 5, 6, 7, 8, 9].includes(position);
const staffOnly = user => user.role === "hr" && !user.duty;
const canConfirmTask = (user, position) => user.duty
  ? staffDuties[user.duty]?.[1] === position
  : staffOnly(user) && ([8, 9].includes(position) || (user.demo_access && demoRecordedPositions.includes(position)));
const canConfigure = user => staffOnly(user) || user.duty === "admin";
const settingsOwner = user => user.duty ? user.issued_by : user.id;
const departmentDuty = ["Кафедра", 0];
const allDuties = { ...staffDuties, department: departmentDuty, admin: ["Администратор справочников", 0] };
const ownerLabel = position => owners[position] ?? "Управление кадрового обеспечения";
const officialInstructions = "https://www.fa.ru/employee/applying/npr/";

function defaultSpec(category) {
  const links = routes.tasks[category][0].resources;
  const academic = ["faculty", "research", "teacher"].includes(category);
  return [
    { label: academic ? links[0].label : "Заявление о приёме на работу", url: academic ? links[0].url : officialInstructions, required: true },
    { label: "Полный комплект документов по перечню УКО", url: officialInstructions, required: true },
    ...links.slice(academic ? 1 : 0, -1).map(resource => ({ ...resource, required: !resource.label.includes("если требуется") })),
  ];
}

function documentSpec(employee, position) {
  if (position === 1) return employee.document_spec ? JSON.parse(employee.document_spec) : defaultSpec(employee.route_type);
  return hasUploads(position) ? [{ label: "Подтверждающий файл", required: false }] : [];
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
${location?.address ? "" : `<p class="muted"><a href="${officialInstructions}">Адреса и контакты на сайте университета</a></p>`}</div>`;
}

async function taskFor(db, id, position) {
  return db.prepare("SELECT * FROM onboarding_tasks WHERE employee_id = ? AND position = ?").bind(id, position).first();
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

async function eventsFor(db, employeeId, position) {
  const query = `SELECT e.*, a.full_name, a.role, a.duty, t.title
      FROM workflow_events e JOIN accounts a ON a.id = e.actor_id
      JOIN onboarding_tasks t ON t.employee_id = e.employee_id AND t.position = e.position
      WHERE e.employee_id = ?`;
  const statement = position ? db.prepare(query + " AND e.position = ? ORDER BY e.id DESC LIMIT 100").bind(employeeId, position)
    : db.prepare(query + " ORDER BY e.id DESC LIMIT 200").bind(employeeId);
  return (await statement.all()).results;
}

const actions = {
  submit: "Отправлено на проверку", return: "Возвращено", approve: "Согласовано",
  ready: "Этап открыт", military_required: "Воинский учёт требуется", military_skipped: "Воинский учёт не требуется", done: "Выполнено", export: "Сформирована выгрузка для 1С",
};

function eventList(events, includeTask = false) {
  if (!events.length) return '<p class="muted">Действий пока нет.</p>';
  return `<ul class="events">${events.map(event => `<li><strong>${html(actions[event.action])}${includeTask ? ` · ${html(event.title)}` : ""}</strong>
<small>${html(promptDate(event.occurred_at))} · ${html(event.full_name || "Кадровик УКО")}</small>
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

function waitingReason(position) {
  if (position === 10) return "Этап откроется после отметок о подписании трудового договора и ознакомлении с приказом.";
  if (position >= 11) return "Этап откроется после договора, приказа, медосмотра, четырёх инструктажей и воинского учёта, если он требуется.";
  return "Этап откроется после согласования комплекта документов кадровиком.";
}

function taskPage(user, employee, task, files, events, location, routeTasks, message, status = 200) {
  const spec = task.position === 2 && employee.sex !== "M" ? [] : documentSpec(employee, task.position);
  const url = taskUrl(employee, task.position);
  const correction = task.status === "returned" ? events.find(event => event.action === "return") : null;
  const requiredRepairs = new Map(JSON.parse(correction?.corrections ?? "[]").map(item => [item.slot, item.version]));
  const isEmployee = user.role === "employee";
  const canUpload = isEmployee && canEdit(task.status);
  const documents = spec.map((item, index) => {
    const slot = String(index);
    const versions = files.filter(file => file.slot === slot);
    const latest = versions[0];
    const correctionRequired = requiredRepairs.has(slot) && (latest?.id ?? null) === requiredRepairs.get(slot);
    return `<section class="file-slot"><h3>${html(item.label)}</h3>
<p class="muted">${item.required ? "Обязательно" : "По необходимости"}${item.url ? ` · <a href="${html(item.url)}">Бланк или инструкция</a>` : ""}</p>
${correctionRequired ? '<p class="errorlist">Нужна новая версия файла.</p>' : ""}
${latest ? `<p class="file-name"><a href="/workflow-file/${latest.id}/">${html(latest.original_name)}</a></p>
${versions.length > 1 ? `<details><summary>Предыдущие версии</summary><ul>${versions.slice(1).map(file => `<li><a href="/workflow-file/${file.id}/">${html(file.original_name)}</a> · ${html(promptDate(file.uploaded_at))}</li>`).join("")}</ul></details>` : ""}` : '<p class="muted">Файл ещё не загружен.</p>'}
${canUpload ? `<form method="post" enctype="multipart/form-data" action="${url}upload/" class="upload-form">
<input type="hidden" name="slot" value="${slot}"><label class="sr-only" for="upload-${slot}">Файл для позиции ${html(item.label)}</label>
<input id="upload-${slot}" name="file" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" required>
<button class="button button-outline">${latest ? "Заменить файл" : "Загрузить"}</button></form>` : ""}</section>`;
  }).join("");
  const missing = spec.some((item, index) => item.required && !files.some(file => file.slot === String(index)));
  const unrepaired = [...requiredRepairs].some(([slot, version]) => (files.find(file => file.slot === slot)?.id ?? null) === version);
  const demoFill = user.demo_access && task.position === 1 && canUpload && (missing || unrepaired)
    ? buttonForm(url + "demo-fill/", correction ? "Подставить исправленные учебные файлы" : "Подставить учебные документы", undefined, "", true) : "";
  const submit = task.position === 1 && canUpload && !missing && !unrepaired
    ? buttonForm(url + "submit/", "Отправить комплект на проверку", task.revision)
    : task.position === 1 && canUpload ? '<p class="muted">Отправка станет доступна, когда загружены обязательные файлы и исправлены отмеченные позиции.</p>' : "";
  const review = staffOnly(user) && task.position === 1 && task.status === "review"
    ? `<section class="panel form-panel stack"><h2>Проверка комплекта</h2>
${buttonForm(url + "approve/", "Согласовать комплект", task.revision)}
${buttonForm(url + "return/", "Вернуть на исправление", task.revision,
      `<fieldset><legend>Позиции для исправления</legend>${spec.map((item, index) => `<label class="check-option"><input type="checkbox" name="slot" value="${index}">${html(item.label)}</label>`).join("")}</fieldset>
      ${textarea("comment", "Комментарий для сотрудника").replace("<textarea", "<textarea required")}`, true)}</section>` : "";
  const confirm = task.position > 1 && task.status === "ready" && canConfirmTask(user, task.position)
    ? `<section class="panel form-panel">${buttonForm(url + "complete/", "Подтвердить выполнение", task.revision,
      '<div class="field"><label for="completed_on">Дата выполнения (по необходимости)</label><input id="completed_on" name="completed_on" type="date"></div>')}</section>` : "";
  const wizard = isEmployee ? wizardLayout(employee, task, routeTasks) : null;
  const backlink = user.duty ? "/duties/" : `/staff/route/${employee.id}/`;
  return page(task.title, `${wizard?.header ?? `<a class="back" href="${backlink}">${user.duty ? "К задачам подразделения" : "К маршруту сотрудника"}</a>`}
<div class="page-heading"><h1>${html(task.title)}</h1><p class="muted">${html(employee.full_name)} · ${html(employee.department)}</p>
<p><span class="status status-${html(task.status)}">${html(statuses[task.status])}</span></p>
${task.status === "waiting" ? `<p class="muted">${html(task.position === 2 && !employee.sex ? "Кадровик уточнит пол и необходимость воинского учёта в карточке сотрудника." : waitingReason(task.position))}</p>` : ""}</div>
${isEmployee && task.position > 1 && task.status === "ready" ? `<p class="muted">Выполнение подтверждает ${html(user.demo_access && demoRecordedPositions.includes(task.position) ? "кадровик УКО" : ownerLabel(task.position))}.</p>` : ""}
${errorMessage(message)}${correction ? `<section class="panel form-panel return-note"><h2>Что нужно исправить</h2><p class="message-text">${html(correction.note)}</p></section>` : ""}
<div class="stack"><section class="panel form-panel"><h2>Инструкция</h2>
${task.position === 2 && employee.sex !== "M" ? `<p>${employee.sex === "F" ? "Этот этап не входит в маршрут сотрудника." : "Обратитесь в УКО, если нужно уточнить сведения."}</p>`
  : `<p>${html(task.description)}</p>${locationInfo(task.position, location)}`}
${task.position > 1 ? taskLinks(task) : ""}
${isEmployee && task.position === 3 && ["ready","done"].includes(task.status) ? '<p><a class="button button-outline" href="/employee/referral/">Открыть учебное направление</a></p>' : ""}</section>
${spec.length ? `<section class="panel form-panel stack"><h2>${task.position === 1 ? "Документы комплекта" : "Подтверждение этапа"}</h2>${demoFill}${documents}${submit}</section>` : ""}
${review}${confirm}${wizard ? `<details class="panel form-panel"><summary>История этапа</summary>${eventList(events)}</details>`
  : `<section class="panel form-panel"><h2>История этапа</h2>${eventList(events)}</section>`}</div>${wizard?.footer ?? ""}`,
  { account: user, status, layout: wizard ? "wizard-layout" : "" });
}

const taskReadySql = `employee_id = ? AND status = 'waiting'
 AND EXISTS (SELECT 1 FROM onboarding_tasks d WHERE d.employee_id = onboarding_tasks.employee_id AND d.position = 1 AND d.status = 'done')
 AND (
   (position BETWEEN 3 AND 9 OR (position = 2 AND EXISTS (
      SELECT 1 FROM accounts a WHERE a.id = onboarding_tasks.employee_id AND a.sex = 'M')))
   OR (position BETWEEN 10 AND 12
     AND NOT EXISTS (SELECT 1 FROM onboarding_tasks d WHERE d.employee_id = onboarding_tasks.employee_id AND d.position IN (8, 9) AND d.status <> 'done')
     AND (position = 10 OR NOT EXISTS (SELECT 1 FROM onboarding_tasks d WHERE d.employee_id = onboarding_tasks.employee_id
                           AND d.position BETWEEN 2 AND 7 AND d.status NOT IN ('done', 'skipped'))))
 )`;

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
  const result = await db.batch([
    db.prepare(`INSERT INTO workflow_events(employee_id, position, actor_id, action, note, corrections, occurred_at, from_status, to_status)
      SELECT employee_id, position, ?, ?, ?, ?, ?, ?, ? FROM onboarding_tasks WHERE ${match}`)
      .bind(actor.id, action, comment, JSON.stringify(corrections), Date.now(), task.status, status, ...args),
    db.prepare(`UPDATE onboarding_tasks SET status = ?, revision = revision + 1 WHERE ${match}`).bind(status, ...args),
    ...openTasks(db, actor, employee),
  ]);
  return result[1].meta.changes === 1;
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

async function fillDemoFiles(env, employee, task) {
  const [files, events] = await Promise.all([filesFor(env.DB, employee.id, task.position), eventsFor(env.DB, employee.id, task.position)]);
  const lastReturn = task.status === "returned" && events.find(event => event.action === "return");
  const targeted = new Map(JSON.parse(lastReturn?.corrections ?? "[]").map(item => [item.slot, item.version]));
  for (const [index, document] of documentSpec(employee, task.position).entries()) {
    const slot = String(index);
    const latest = files.find(file => file.slot === slot)?.id ?? null;
    const needsCorrection = targeted.has(slot) && latest === targeted.get(slot);
    if ((!latest && document.required) || needsCorrection) {
      const prefix = needsCorrection ? "Исправленный-учебный-файл" : "Учебный-файл";
      const stored = await persistFile(env, employee, task, slot, `${prefix}-${index + 1}.pdf`, "application/pdf", fixturePdf(index));
      if (!stored) return false;
    }
  }
  return true;
}

async function loadFile(request, env, account, id) {
  const found = await env.DB.prepare("SELECT * FROM file_versions WHERE id = ?").bind(id).first();
  const employee = found && await employeeFor(env.DB, account, found.employee_id);
  if (!employee || !taskAllowed(account, found.position) || (found.position === 2 && employee.sex !== "M")) {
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
  const storedTask = await taskFor(env.DB, employee.id, position);
  const task = storedTask && visibleMilitaryTask(employee, storedTask);
  if (!task || (account.duty && !["ready", "done"].includes(task.status))) {
    return problem("Этап недоступен", "Откройте список доступных задач.", 404, account);
  }
  const url = taskUrl(employee, position);
  if (position === 2 && employee.sex !== "M" && ((request.method !== "GET" && action !== "navigate") || account.duty)) {
    return problem("Этап недоступен", "Воинский учёт в маршруте доступен только мужчинам.", 403, account);
  }
  const show = async (reason, status) => {
    const [files, events, locations, routeTasks] = await Promise.all([
      filesFor(env.DB, employee.id, position), eventsFor(env.DB, employee.id, position),
      directoryFor(env.DB, employee.issued_by),
      account.role === "employee" ? Promise.resolve(employeeTaskQuery(env.DB, employee.id).all()).then(result => result.results) : [],
    ]);
    const hideFiles = position === 2 && employee.sex !== "M";
    return taskPage(account, employee, task, hideFiles ? [] : files, events, locations[position], routeTasks.map(item => visibleMilitaryTask(employee, item)), reason, status);
  };
  if (request.method === "GET" && !action) return show();
  if (request.method !== "POST" || !action) return problem("Действие недоступно", "Вернитесь в карточку этапа.", 405, account);

  const employeeRole = account.role === "employee";
  if (action === "navigate") {
    return employeeRole ? moveEmployeeStep(env.DB, account, task, request)
      : problem("Нет доступа", "Пошаговое прохождение доступно в кабинете сотрудника.", 403, account);
  }
  if (action === "demo-fill") {
    if (!employeeRole || !account.demo_access || position !== 1 || !canEdit(task.status)) {
      return problem("Действие недоступно", "Учебные файлы доступны в демонстрации.", 403, account);
    }
    return await fillDemoFiles(env, employee, task) ? redirect(url) : show("Статус этапа изменился.", 409);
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

  let status;
  let comment = "";
  let corrections = [];
  if (action === "submit" && employeeRole && position === 1 && canEdit(task.status)) {
    const [files, events] = await Promise.all([filesFor(env.DB, employee.id, position), eventsFor(env.DB, employee.id, position)]);
    const latest = slot => files.find(file => file.slot === slot)?.id ?? null;
    const returned = task.status === "returned" && events.find(event => event.action === "return");
    if (documentSpec(employee, position).some((item, index) => item.required && !latest(String(index)))
      || (returned && JSON.parse(returned.corrections).some(item => latest(item.slot) === item.version))) {
      return show("Загрузите обязательные файлы и замените документы, отмеченные кадровиком.", 400);
    }
    status = "review";
  } else if (position === 1 && staffOnly(account) && task.status === "review" && ["approve", "return"].includes(action)) {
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
  } else if (action === "complete" && position > 1 && task.status === "ready" && canConfirmTask(account, position)) {
    const day = form.get("completed_on") ?? "";
    if (day && !validDay(day)) return show("Проверьте дату выполнения.", 400);
    if (day) comment = "Дата выполнения — " + day.split("-").reverse().join(".");
    status = "done";
    action = "done";
  } else {
    return problem("Действие недоступно", "У вашей роли нет доступа к этому действию или изменился статус этапа.", 403, account);
  }
  return (await changeTask(env.DB, account, employee, task, action, status, comment, corrections))
    ? redirect(url)
    : problem("Карточка обновилась", "Откройте этап заново, чтобы увидеть его текущий статус.", 409, account);
}

function staffNavigation(account) {
  const home = account?.duty === "admin" ? '<a href="/demo-admin/">Администрирование</a>' : '<a href="/staff/">Сотрудники</a>';
  return `<nav class="staff-nav" aria-label="Управление онбордингом">
${home}<a href="/staff/duties/">Ответственные</a>
<a href="/staff/directory/">Справочник</a><a href="/staff/templates/">Комплекты документов</a>
<a href="/staff/categories/">Категории приёма</a></nav>`;
}

async function staffRoute(env, account, employee) {
  const { results: storedTasks } = await env.DB.prepare("SELECT * FROM onboarding_tasks WHERE employee_id = ? ORDER BY position")
    .bind(employee.id).all();
  const tasks = storedTasks.map(task => visibleMilitaryTask(employee, task));
  const events = await eventsFor(env.DB, employee.id);
  const completed = tasks.length > 0 && tasks.every(task => finalStatus(task.status));
  return page("Маршрут сотрудника", `${staffNavigation(account)}<div class="page-heading"><p class="kicker">Кабинет УКО</p>
<h1>${html(employee.full_name)}</h1><p class="muted">${html(employee.department)} · ${html(employee.username)}</p>
<p><strong>${completed ? "Оформление завершено" : "Оформление продолжается"}</strong>${employee.start_date ? ` · Первый рабочий день ${html(businessDay(employee.start_date))}` : ""}${employee.due_date ? ` · Срок ${html(employee.due_date.split("-").reverse().join("."))}` : ""}</p></div>
<div class="stack"><section class="panel form-panel"><h2>Этапы оформления</h2><ul class="staff-tasks">${tasks.map(task => `
<li><a href="${taskUrl(employee, task.position)}">${html(task.title)}</a> <span class="status status-${html(task.status)}">${html(statuses[task.status])}</span></li>`).join("")}</ul></section>
<section class="panel form-panel stack"><h2>Действия кадровика</h2>
${buttonForm(`/staff/route/${employee.id}/sex/`, "Сохранить пол и воинский учёт", undefined,
  employeeSexFields(employee.sex, tasks.find(task => task.position === 2)?.status === "skipped" ? "no" : employee.sex ? "yes" : "", "edit"), true)}
${buttonForm(`/staff/route/${employee.id}/schedule/`, "Сохранить даты", undefined,
`<div class="date-fields"><div class="field"><label for="schedule-start">Первый рабочий день</label><input id="schedule-start" type="date" name="start_date" value="${html(employee.start_date)}"></div>
<div class="field"><label for="schedule-due">Срок оформления</label><input id="schedule-due" type="date" name="due_date" value="${html(employee.due_date)}"></div></div>`, true)}
${tasks[0]?.status === "done" ? buttonForm(`/staff/route/${employee.id}/export/`, "Скачать демонстрационную выгрузку для 1С", undefined, "", true) : '<p class="muted">Выгрузка станет доступна после согласования комплекта.</p>'}
<details><summary>Выдать новый временный пароль</summary><p class="muted">Текущий пароль и активные сеансы сотрудника будут сброшены.</p>
${buttonForm(`/staff/route/${employee.id}/reset/`, "Выдать новый пароль", undefined, "", true)}</details></section>
<section class="panel form-panel"><h2>История маршрута</h2>${eventList(events, true)}</section></div>`, { account });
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
    [employee.full_name, employee.department, routes.labels[employee.route_type], employee.username, "Согласовано", "Демонстрационная"],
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
  const { results } = await env.DB.prepare(`SELECT t.employee_id AS id, t.position, t.title, t.status, a.full_name, a.department
    FROM onboarding_tasks t JOIN accounts a ON t.employee_id = a.id
    WHERE a.issued_by = ? AND t.position = ? AND (t.position <> 2 OR a.sex = 'M') AND t.status IN ('ready', 'done')
    ORDER BY t.status DESC, a.created_at DESC LIMIT 200`).bind(account.issued_by, position).all();
  return page("Задачи подразделения", `<div class="page-heading"><p class="kicker">${html(label)}</p><h1>Задачи подразделения</h1></div>
<section class="panel form-panel"><h2>${html(label)}</h2>
${results.length ? `<ul class="staff-tasks">${results.map(task => `<li><a href="${taskUrl(task, position)}">${html(task.full_name)}</a> · ${html(task.department)} <span class="status status-${task.status}">${html(statuses[task.status])}</span></li>`).join("")}</ul>` : '<p class="muted">Доступных задач пока нет.</p>'}</section>`, { account });
}

async function dutyManagement(request, env, account, origin) {
  const db = env.DB;
  const owner = settingsOwner(account);
  const roles = staffOnly(account) ? allDuties : { ...staffDuties, department: departmentDuty };
  const availableRoles = Object.fromEntries(Object.entries(roles).filter(([role]) =>
    !account.demo_access || !demoRecordedDuties.has(role)));
  let message = "";
  if (request.method === "POST") {
    const data = await readForm(request);
    const duty = data?.get("duty");
    const id = data?.get("submission_id");
    const name = (data?.get("full_name") ?? "").trim();
    const scope = (data?.get("department_scope") ?? "").trim();
    const permittedDepartment = duty !== "department" || (scope && await db.prepare(
      "SELECT id FROM accounts WHERE issued_by=? AND role='employee' AND department=? LIMIT 1").bind(owner, scope).first());
    if (!Object.hasOwn(availableRoles, duty ?? "") || !permittedDepartment || !name || name.length > 150 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id ?? "")) {
      message = "Укажите имя и роль. Для роли «Кафедра» дополнительно укажите кафедру сотрудника из списка УКО.";
    } else {
      const username = "fu-" + id.replaceAll("-", "");
      const password = randomHex(12);
      const result = await db.prepare(`INSERT INTO accounts
        (id, username, password_hash, role, duty, must_change, full_name, department, issued_by, created_at)
        VALUES (?, ?, ?, 'hr', ?, 1, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
        .bind(id, username, await passwordHash(password), duty, name, duty === "department" ? scope : availableRoles[duty][0], owner, Date.now()).run();
      return result.meta.changes === 1 ? issuedPage(account, { username, fullName: name, department: availableRoles[duty][0],
        signInUrl: new URL("/sign-in/", origin).href }, password) : redirect("/staff/duties/");
    }
  }
  const { results } = await db.prepare("SELECT * FROM accounts WHERE issued_by = ? AND duty <> '' ORDER BY created_at DESC LIMIT 200")
    .bind(owner).all();
  const operators = results.filter(operator => !account.demo_access || !demoRecordedDuties.has(operator.duty));
  return page("Ответственные", `${staffNavigation(account)}<div class="page-heading"><h1>Ответственные подразделения</h1></div>
<div class="stack"><section class="panel form-panel"><h2>Выдать доступ ответственному</h2>
<form action="/staff/duties/" method="post" class="stack">${errorMessage(message)}
<input type="hidden" name="submission_id" value="${crypto.randomUUID()}">
${field("full_name", "Имя ответственного")}
<div class="field"><label for="duty">Подразделение</label><select required name="duty" id="duty">
${options(Object.fromEntries(Object.entries(availableRoles).map(([key, [title]]) => [key, title])), "Выберите подразделение")}</select></div>
<div class="field"><label for="department_scope">Назначенная кафедра (для роли «Кафедра»)</label><input id="department_scope" name="department_scope" maxlength="150"></div>
<div><button class="button button-primary">Выдать доступ</button></div></form></section>
<section class="panel form-panel"><h2>Действующие учётные записи</h2>
${operators.length ? `<ul class="staff-tasks">${operators.map(user => `<li>${html(user.full_name)} · ${html(user.department)} · <code>${html(user.username)}</code></li>`).join("")}</ul>` : '<p class="muted">Учётных записей пока нет.</p>'}</section></div>`, { account, layout: "narrow", status: message ? 400 : 200 });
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
  const routeMatch = /^\/staff\/route\/([0-9a-f-]{36})\/(?:(export|reset|schedule|sex)\/)?$/.exec(path);
  const taskMatch = /^\/workflow\/([0-9a-f-]{36})\/(\d{1,2})\/(?:(upload|submit|return|approve|complete|demo-fill|navigate)\/)?$/.exec(path);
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
      if (match[2] === "export" && request.method === "POST") return staffExport(env, account, employee);
      if (match[2] === "reset" && request.method === "POST") return resetEmployee(env, account, employee, url.origin);
      if (match[2] === "sex" && request.method === "POST") return updateEmployeeSex(request, env, account, employee);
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
  return { ...routes.labels, ...Object.fromEntries(results.map(item => [item.category, item.label])) };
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

function employeeSexFields(sex, military, suffix = "new") {
  return `<div data-military-fields class="stack">
<div class="field"><label for="sex-${suffix}">Пол</label><select required name="sex" id="sex-${suffix}">
${options({ M: "М", F: "Ж" }, "Выберите пол", sex)}</select></div>
<div class="field" data-military-choice><label for="military-${suffix}">Воинский учёт</label><select name="military" id="military-${suffix}">
${options({ yes: "Требуется", no: "Не требуется" }, "Выберите вариант", military)}</select>
<p class="muted">Указывается для мужчин.</p></div>
<p class="muted" data-military-skip hidden>Воинский учёт не требуется.</p></div>`;
}

function validSexChoice(sex, military) {
  return sex === "F" || (sex === "M" && ["yes", "no"].includes(military));
}

function visibleMilitaryTask(employee, task) {
  if (task.position !== 2 || employee.sex === "M") return task;
  if (employee.sex === "F") return { ...task, status: "skipped" };
  return finalStatus(task.status) ? task : { ...task, status: "waiting" };
}

async function updateEmployeeSex(request, env, account, employee) {
  const form = await readForm(request);
  const sex = form?.get("sex");
  const military = form?.get("military");
  if (!validSexChoice(sex, military)) {
    return problem("Проверьте карточку", "Укажите пол. Для мужчины также выберите, требуется ли воинский учёт.", 400, account);
  }
  const db = env.DB;
  const task = await taskFor(db, employee.id, 2);
  if (!task) return problem("Этап недоступен", "Откройте маршрут сотрудника.", 404, account);
  const required = sex === "M" && military === "yes";
  const target = required ? (["ready", "done"].includes(task.status) ? task.status : "waiting") : "skipped";
  const audit = required ? "military_required" : "military_skipped";
  const result = await db.batch([
    db.prepare(`UPDATE accounts SET sex=? WHERE id=? AND issued_by=?
      AND EXISTS (SELECT 1 FROM onboarding_tasks WHERE employee_id=? AND position=2 AND revision=?)`)
      .bind(sex, employee.id, account.id, employee.id, task.revision),
    db.prepare(`INSERT INTO workflow_events(employee_id,position,actor_id,action,occurred_at,from_status,to_status)
      SELECT employee_id,position,?,?,?,status,? FROM onboarding_tasks
      WHERE employee_id=? AND position=2 AND revision=? AND status<>?`)
      .bind(account.id, audit, Date.now(), target, employee.id, task.revision, target),
    db.prepare(`UPDATE onboarding_tasks SET status=?,revision=revision+1 WHERE employee_id=? AND position=2 AND revision=?`)
      .bind(target, employee.id, task.revision),
    ...openTasks(db, account, employee),
  ]);
  if (!result[2].meta.changes) return problem("Карточка обновилась", "Откройте маршрут и повторите изменение.", 409, account);
  return redirect(`/staff/route/${employee.id}/`);
}
