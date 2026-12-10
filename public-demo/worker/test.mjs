import assert from "node:assert/strict";
import { pbkdf2Sync } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import worker from "../dist/server/index.js";

const sqlite = new DatabaseSync(":memory:");
for (const filename of (await readdir(new URL("../drizzle/", import.meta.url))).filter(name => name.endsWith(".sql")).sort()) {
  sqlite.exec(await readFile(new URL(`../drizzle/${filename}`, import.meta.url), "utf8"));
}

function prepare(sql, params = []) {
  const statement = sqlite.prepare(sql);
  return {
    bind: (...values) => prepare(sql, values),
    first: () => statement.get(...params) ?? null,
    all: () => ({ results: statement.all(...params) }),
    run: () => ({ meta: statement.run(...params) }),
  };
}

const DB = {
  prepare,
  async batch(statements) {
    sqlite.exec("BEGIN");
    try {
      const result = statements.map(statement => statement.run());
      sqlite.exec("COMMIT");
      return result;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
};

const origin = "https://demo.example.test";
const demoPassword = "TestOnly!onboarding123";
const salt = Buffer.alloc(16, 1);
const hash = pbkdf2Sync(demoPassword, salt, 100000, 32, "sha256");
const objects = new Map();
const FILES = {
  async put(key, value) { objects.set(key, value); },
  async get(key) {
    const value = objects.get(key);
    return value ? { body: value, size: value.byteLength } : null;
  },
  async delete(key) { objects.delete(key); },
};
const env = { DB, FILES, HR_PASSWORD_HASH: `${salt.toString("hex")}:${hash.toString("hex")}` };

class Browser {
  cookies = new Map();
  constructor(ip) { this.ip = ip; }
  async request(path, method = "GET", data, requestOrigin = origin) {
    const headers = { Cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join("; "), "CF-Connecting-IP": this.ip };
    if (method === "POST") headers.Origin = requestOrigin;
    const body = data instanceof FormData ? data : data ? new URLSearchParams(data) : undefined;
    const response = await worker.fetch(new Request(origin + path, { method, headers, body }), env);
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const index = pair.indexOf("=");
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return { status: response.status, to: response.headers.get("Location"), text: await response.text(), headers: response.headers };
  }
}

const hr = new Browser("192.0.2.1");
const employee = new Browser("192.0.2.2");
const oldSession = new Browser("192.0.2.3");
assert.equal((await employee.request("/employee/checklist/")).to, "/sign-in/");
assert.equal((await hr.request("/sign-in/", "POST", { username: "kadry-demo", password: demoPassword })).to, "/staff/");
assert.equal((await hr.request("/sign-out/", "POST", undefined, "https://outside.test")).status, 403);
const formPage = await hr.request("/staff/new/");
const submissionId = /name="submission_id" value="([^"]+)"/.exec(formPage.text)[1];
const fields = { full_name: "Демо Тест", department: "Кафедра Тест", route_type: "faculty", sex: "F", military: "no", submission_id: submissionId };
const issued = await hr.request("/staff/new/", "POST", fields);
assert.equal(issued.status, 200);
const username = /id="issued-login">([^<]+)</.exec(issued.text)[1];
const password = /id="issued-password">([^<]+)</.exec(issued.text)[1];
assert.equal((await hr.request("/staff/new/", "POST", fields)).to, "/staff/");

for (const browser of [employee, oldSession]) {
  assert.equal((await browser.request("/sign-in/", "POST", { username, password })).to, "/employee/password/");
}
assert.equal((await employee.request("/employee/checklist/")).to, "/employee/password/");
assert.equal((await employee.request("/staff/")).status, 403);
const newPassword = "Employee!checklist123";
assert.equal((await employee.request("/employee/password/", "POST", {
  old_password: password, new_password: newPassword, confirmation: newPassword,
})).to, "/employee/checklist/");
const checklist = await employee.request("/employee/checklist/");
assert.match(checklist.text, /Мой чек-лист/);
assert.match(checklist.text, /Демо Тест/);
assert.match(checklist.text, /Не требуется/);
assert.match(checklist.text, /Заявление о приёме на должность ППС/);
assert.equal((await oldSession.request("/employee/checklist/")).to, "/sign-in/");
assert.equal((await oldSession.request("/sign-in/", "POST", { username, password })).status, 401);
assert.equal((await oldSession.request("/sign-in/", "POST", { username, password: newPassword })).to, "/employee/checklist/");
assert.equal((await hr.request("/employee/checklist/")).status, 403);
assert.equal((await hr.request("/sign-out/", "POST")).to, "/sign-in/");
assert.equal((await hr.request("/staff/")).to, "/sign-in/");
console.log("Shared database, separate sessions, forced password change, authorization, duplicate issuance and logout passed.");

const details = `/workflow/${submissionId}/1/`;
const route = `/staff/route/${submissionId}/`;
const taskUrlFor = position => `/workflow/${submissionId}/${position}/`;
const revision = text => /name="revision" value="([^"]+)"/.exec(text)[1];
const htmlFile = /href="(\/workflow-file\/\d+\/)"/;
function fileForm(slot, name) {
  const form = new FormData();
  form.set("slot", String(slot));
  form.set("file", new File(["%PDF-1.6\n% Synthetic QA file\n%%EOF"], name, { type: "application/pdf" }));
  return form;
}

assert.equal((await hr.request("/sign-in/", "POST", { username: "kadry-demo", password: demoPassword })).to, "/staff/");
assert.equal((await employee.request(details + "submit/", "POST", { revision: 0 })).status, 400);
assert.equal((await hr.request(taskUrlFor(8) + "complete/", "POST", { revision: 0 })).status, 403);
for (const slot of [0, 1, 3]) {
  assert.equal((await employee.request(details + "upload/", "POST", fileForm(slot, `demo-${slot}.pdf`))).to, details);
}
let docs = await employee.request(details);
const fileUrl = htmlFile.exec(docs.text)[1];
assert.equal((await employee.request(fileUrl)).status, 200);
assert.equal((await new Browser("192.0.2.4").request(fileUrl)).to, "/sign-in/");
assert.equal((await hr.request(fileUrl)).headers.get("Content-Disposition").split(";")[0], "attachment");
assert.equal((await employee.request(details + "submit/", "POST", { revision: revision(docs.text) })).to, details);
docs = await hr.request(details);
assert.match(docs.text, /На проверке/);
assert.equal((await employee.request(details + "upload/", "POST", fileForm(0, "locked.pdf"))).status, 403);
assert.equal((await hr.request(details + "return/", "POST", { revision: revision(docs.text), slot: 0 })).status, 400);
assert.equal((await hr.request(details + "return/", "POST", { revision: revision(docs.text), slot: 0, comment: "Замените заявление" })).to, details);
docs = await employee.request(details);
assert.match(docs.text, /Замените заявление/);
assert.match(docs.text, /Нужна новая версия/);
const lastRevision = sqlite.prepare("SELECT revision FROM onboarding_tasks WHERE employee_id = ? AND position = 1").get(submissionId).revision;
assert.equal((await employee.request(details + "submit/", "POST", { revision: lastRevision })).status, 400);
assert.equal((await employee.request(details + "upload/", "POST", fileForm(0, "application-revised.pdf"))).to, details);
docs = await employee.request(details);
assert.match(docs.text, /Предыдущие версии/);
assert.match(docs.text, /demo-1.pdf/);
assert.equal((await employee.request(details + "submit/", "POST", { revision: revision(docs.text) })).to, details);
docs = await hr.request(details);
assert.equal((await hr.request(details + "approve/", "POST", { revision: revision(docs.text) })).to, details);
const taskStatus = position => sqlite.prepare("SELECT status FROM onboarding_tasks WHERE employee_id = ? AND position = ?").get(submissionId, position).status;
assert.equal(taskStatus(2), "skipped");
assert.equal(taskStatus(3), "ready");
assert.equal(taskStatus(7), "ready");
assert.equal(taskStatus(11), "waiting");

async function createDuty(duty, number) {
  const staffPage = await hr.request("/staff/duties/");
  assert.equal(staffPage.status, 200, staffPage.text);
  const id = /name="submission_id" value="([^"]+)"/.exec(staffPage.text)[1];
  const issued = await hr.request("/staff/duties/", "POST", { duty, submission_id: id, full_name: "Демо Ответственный" });
  const staffLogin = /id="issued-login">([^<]+)</.exec(issued.text)[1];
  const temporary = /id="issued-password">([^<]+)</.exec(issued.text)[1];
  const staff = new Browser(`192.0.2.${number}`);
  const password = "Specialist!98765432";
  assert.equal((await staff.request("/sign-in/", "POST", { username: staffLogin, password: temporary })).to, "/employee/password/");
  assert.equal((await staff.request("/employee/password/", "POST", {
    old_password: temporary, new_password: password, confirmation: password,
  })).to, "/duties/");
  return staff;
}

const medical = await createDuty("medical", 5);
assert.match((await medical.request("/duties/")).text, /Демо Тест/);
assert.equal((await medical.request(taskUrlFor(4))).status, 403);
assert.equal((await medical.request(fileUrl)).status, 404);
for (const [operator, position] of [[hr, 8], [hr, 9], [medical, 3]]) {
  const task = await operator.request(taskUrlFor(position));
  assert.equal((await operator.request(taskUrlFor(position) + "complete/", "POST", { revision: revision(task.text) })).to, taskUrlFor(position));
}
assert.equal(taskStatus(10), "ready");
assert.equal(taskStatus(11), "waiting");
for (const [index, [duty, position]] of [["civil", 7], ["safety", 4], ["info", 6], ["fire", 5], ["guard", 11], ["it", 10], ["payroll", 12]].entries()) {
  const operator = await createDuty(duty, 10 + index);
  const task = await operator.request(taskUrlFor(position));
  assert.equal((await operator.request(taskUrlFor(position) + "complete/", "POST", { revision: revision(task.text) })).to, taskUrlFor(position));
  const summary = await employee.request("/employee/checklist/");
  assert.equal(summary.text.includes("Оформление завершено"), position === 12);
}
const exported = await hr.request(route + "export/", "POST", {});
assert.equal(exported.status, 200);
assert.match(exported.headers.get("Content-Type"), /text\/csv/);
assert.match((await hr.request(route)).text, /Сформирована выгрузка для 1С/);
assert.match((await employee.request("/employee/history/")).text, /Замените заявление/);
console.log("Uploads, scoped download, revision history, return and resubmit, all duty gates and CSV passed.");

const visitor = new Browser("192.0.2.31");
const secondDemo = new Browser("192.0.2.32");
assert.match((await visitor.request("/demo/")).text, /Попробовать без пароля/);
assert.match((await visitor.request("/sign-in/")).text, /Попробовать без пароля/);
assert.equal((await visitor.request("/sign-in/", "POST", { username: "masha", password: "wrong" })).status, 401);
assert.equal((await visitor.request("/sign-in/", "POST", { username: "masha", password: "1234" })).to, "/staff/");
const seededDemo = (await visitor.request("/demo/")).text;
assert.equal((seededDemo.match(/class="sample-progress"/g) ?? []).length, 7);
assert.deepEqual([...seededDemo.matchAll(/<strong>(\d+)%<\/strong>/g)].map(match => Number(match[1])), [20, 20, 80, 0, 0, 0, 0]);
assert.equal((seededDemo.match(/Пол: Женский/g) ?? []).length, 4);
assert.equal((seededDemo.match(/Пол: Мужской/g) ?? []).length, 3);
assert.equal((await visitor.request("/demo/empty/", "POST", {})).to, "/demo/");
assert.equal((await secondDemo.request("/demo/start/", "POST", { role: "hr" }, "https://outside.test")).status, 403);
assert.equal((await secondDemo.request("/demo/start/", "POST", { role: "hr" })).to, "/employee/checklist/");
const quickChecklist = await secondDemo.request("/employee/checklist/");
assert.match(quickChecklist.text, /Смирнова Елена Андреевна/);
assert.doesNotMatch(quickChecklist.text, /Переключить роль|Волков Андрей Сергеевич|href="\/staff\//);
for (const path of ["/staff/", "/staff/new/", "/staff/analytics/", "/staff/categories/", "/demo-admin/", "/duties/"]) {
  const denied = await secondDemo.request(path);
  assert.equal(denied.status, 403, path);
  assert.doesNotMatch(denied.text, /Новый сотрудник|Мария Соколова/);
}
const getRole = async (browser, role, target, screen = "") => {
  const values = { role, screen };
  let response = await browser.request("/demo/role/", "POST", values);
  if (response.status === 403) {
    assert.equal((await browser.request("/sign-out/", "POST", {})).to, "/demo/");
    assert.equal((await browser.request("/demo/role/", "POST", values)).to, "/sign-in/");
    assert.equal((await browser.request("/sign-in/", "POST", { username: "masha", password: "1234" })).to, "/staff/");
    response = await browser.request("/demo/role/", "POST", values);
  }
  assert.equal(response.to, target);
  return response;
};
await getRole(secondDemo, "hr", "/staff/");
const unitedRoster = (await secondDemo.request("/staff/")).text;
assert.match(unitedRoster, /Орлов Дмитрий Алексеевич/);
assert.match(unitedRoster, /Волков Андрей Сергеевич/);
assert.match(unitedRoster, /href="\/staff\/new\/">Новый сотрудник/);
const roleMenu = /<select id="quick-role"[\s\S]+?<\/select>/.exec(unitedRoster)[0];
assert.doesNotMatch(roleMenu, /value="(?:support|facultyExtra|military|medical|hrFacilities)"/);
for (const removed of ["military", "medical", "hrFacilities"]) {
  assert.equal((await secondDemo.request("/demo/role/", "POST", { role: removed })).to, "/demo/");
}
const categoryField = /<select required name="route_type"[\s\S]+?<\/select>/.exec((await secondDemo.request("/staff/new/")).text)[0];
assert.match(categoryField, /value="facilities"/);
assert.match(categoryField, /value="faculty"/);
const facilitiesRoute = /href="(\/staff\/route\/[a-f0-9-]+\/)"[^>]*><strong>Орлов Дмитрий Алексеевич/.exec(unitedRoster)[1];
assert.equal((await secondDemo.request(facilitiesRoute)).status, 200);
await getRole(secondDemo, "teacher", "/employee/checklist/");
assert.equal((await secondDemo.request(facilitiesRoute)).status, 403);
await getRole(visitor, "employee", "/employee/checklist/");
const employeePage = await visitor.request("/employee/checklist/");
assert.match(employeePage.text, /Волков Андрей Сергеевич/);
assert.doesNotMatch(employeePage.text, /Переключить роль/);
const employeeHome = await visitor.request("/demo/");
assert.equal(employeeHome.status, 200);
assert.match(employeeHome.text, /Открыть чек-лист/);
assert.match(employeeHome.text, /class="brand" href="\/demo\/"/);
assert.match(employeeHome.text, /href="\/demo\/">Главная/);
assert.match(employeeHome.text, /href="\/employee\/checklist\/">Преподаватель/);
assert.doesNotMatch(employeeHome.text, /Переключить роль|href="\/staff\//);
for (const path of ["/demo/role/", "/demo/start/", "/demo/restart/"]) {
  assert.equal((await visitor.request(path, "POST", { role: "hr" })).status, 403);
}
assert.equal((await visitor.request("/sign-in/", "POST", { username: "masha", password: "1234" })).status, 403);
const demoTask = /href="(\/workflow\/[a-f0-9-]+\/1\/)"/.exec(employeePage.text)[1];
for (const position of [2, 4, 5, 6, 7, 11]) {
  const page = await visitor.request(demoTask.replace(/1\/$/, `${position}/`));
  assert.equal(page.status, 200);
  assert.match(page.text, /href="https:\/\/www\.fa\.ru\/employee\/applying\/guide\/">Адреса и контакты/);
}
assert.equal((await visitor.request(demoTask + "demo-fill/", "POST", {})).status, 404);
for (const slot of [0, 1, 3]) {
  assert.equal((await visitor.request(demoTask + "upload/", "POST", fileForm(slot, `demo-upload-${slot}.pdf`))).to, demoTask);
}
let demoDocuments = await visitor.request(demoTask);
assert.match(demoDocuments.text, /demo-upload-0/);
const demoFile = htmlFile.exec(demoDocuments.text)[1];
await getRole(secondDemo, "hr", "/staff/");
assert.equal((await secondDemo.request(demoFile)).status, 404);
await getRole(visitor, "admin", "/demo-admin/");
assert.match((await visitor.request("/demo-admin/")).text, /Администрирование/);
assert.equal((await visitor.request("/staff/categories/")).status, 200);
assert.equal((await visitor.request("/staff/")).status, 403);
assert.equal((await visitor.request(demoFile)).status, 404);
await getRole(visitor, "employee", "/employee/checklist/");
assert.equal((await visitor.request(demoTask + "submit/", "POST", { revision: revision(demoDocuments.text) })).to, demoTask);
const demoEmployeeId = demoTask.split("/")[2];
const packageRevision = sqlite.prepare("SELECT revision FROM onboarding_tasks WHERE employee_id = ? AND position = 1").get(demoEmployeeId).revision;
for (const action of ["approve", "return"]) {
  assert.equal((await visitor.request(demoTask + action + "/", "POST", { revision: packageRevision, comment: "Попытка сотрудника", slot: 0 })).status, 403);
}
assert.match((await visitor.request("/employee/checklist/")).text, /<strong>0%<\/strong>/);
await getRole(visitor, "hr", "/staff/");
let packagePage = await visitor.request(demoTask);
assert.equal((await visitor.request(demoTask + "return/", "POST", { revision: revision(packagePage.text), slot: 0, comment: "Обновите учебное заявление." })).to, demoTask);
await getRole(visitor, "employee", "/employee/checklist/");
assert.equal((await visitor.request(demoTask + "upload/", "POST", fileForm(0, "demo-corrected.pdf"))).to, demoTask);
demoDocuments = await visitor.request(demoTask);
assert.match(demoDocuments.text, /demo-corrected/);
assert.equal((await visitor.request(demoTask + "submit/", "POST", { revision: revision(demoDocuments.text) })).to, demoTask);
await getRole(visitor, "hr", "/staff/");
packagePage = await visitor.request(demoTask);
assert.equal((await visitor.request(demoTask + "approve/", "POST", { revision: revision(packagePage.text) })).to, demoTask);
const demoPrefix = demoTask.slice(0, -2);
await getRole(visitor, "employee", "/employee/checklist/");
assert.match((await visitor.request("/employee/checklist/")).text, /<strong>10%<\/strong>/);
const medicalRevision = sqlite.prepare("SELECT revision FROM onboarding_tasks WHERE employee_id = ? AND position = 3").get(demoEmployeeId).revision;
assert.equal((await visitor.request(demoPrefix + "3/complete/", "POST", { revision: medicalRevision })).status, 403);
await getRole(visitor, "hr", "/staff/");
assert.match((await visitor.request(demoPrefix + "3/")).text, /Подтвердить выполнение/);
for (const [role, position] of [
  ["hr", 8], ["hr", 9], ["it", 10], ["hr", 3], ["civil", 7], ["safety", 4],
  ["fire", 5], ["info", 6], ["hr", 2], ["guard", 11], ["payroll", 12],
]) {
  await getRole(visitor, role, role === "hr" ? "/staff/" : "/duties/");
  const path = demoPrefix + position + "/";
  const task = await visitor.request(path);
  assert.equal((await visitor.request(path + "complete/", "POST", { revision: revision(task.text) })).to, path);
}
await getRole(visitor, "employee", "/employee/checklist/");
assert.match((await visitor.request("/employee/checklist/")).text, /Оформление завершено/);
await getRole(visitor, "researcher", "/employee/checklist/");
const researcherPage = await visitor.request("/employee/checklist/");
assert.match(researcherPage.text, /Морозов Павел Викторович/);
assert.doesNotMatch(researcherPage.text, /Не требуется/);
assert.match(researcherPage.text, /К выполнению/);
console.log("Demo credentials, no-login launch, isolated visitors, role switch and the complete 12-stage demo passed.");
assert.match((await visitor.request("/demo/")).text, /href="\/employee\/checklist\/">Научный работник/);
await getRole(visitor, "employee", "/employee/checklist/");
const facultyView = (await visitor.request("/employee/checklist/")).text;
const researchView = (await (async () => {
  await getRole(visitor, "researcher", "/employee/checklist/");
  return visitor.request("/employee/checklist/");
})()).text;
assert.match(researchView, /Медорганизация/);
assert.ok(researchView.indexOf('data-position="6"') < researchView.indexOf('data-position="4"'));
const officeWelcome = await getRole(visitor, "office", "/employee/welcome/", "welcome");
assert.equal(officeWelcome.to, "/employee/welcome/");
const welcome = (await visitor.request(officeWelcome.to)).text;
assert.match(welcome, /Первый рабочий день/);
assert.match(welcome, /Белова Ирина Олеговна/);
assert.match(welcome, /Подготовить документы/);
const officeView = (await visitor.request("/employee/checklist/")).text;
assert.ok(officeView.indexOf('id="phase-paperwork"') < officeView.indexOf('id="phase-readiness"'));
assert.ok(facultyView.indexOf('id="phase-readiness"') < facultyView.indexOf('id="phase-paperwork"'));
assert.match(officeView, /0%/);
assert.match(officeView, /Оформление ещё не началось/);
assert.match(officeView, /Охрана труда/);
assert.equal((await hr.request("/sign-in/", "POST", { username: "kadry-demo", password: demoPassword })).to, "/staff/");
assert.equal((await hr.request(route + "schedule/", "POST", { start_date: "2027-01-21", due_date: "2027-02-01" })).to, route);
assert.match((await employee.request("/employee/welcome/")).text, /21\.01\.2027/);
console.log("Employee wording, all three routes, phase order, preboarding and HR scheduling passed.");

await getRole(visitor, "office", "/employee/checklist/");
const adminOverview = await visitor.request("/employee/checklist/");
assert.match(adminOverview.text, /Начать пошагово/);
const adminStep = (await visitor.request("/employee/steps/")).to;
assert.match(adminStep, /\/1\/$/);
const startScreen = await visitor.request(adminStep);
assert.match(startScreen.text, /Этап 1 из 11/);
assert.match(startScreen.text, />Назад<\/button>/);
assert.match(startScreen.text, />Продолжить<\/button>/);
assert.doesNotMatch(startScreen.text, /<h1>Подписание трудового договора<\/h1>/);
const nextScreen = await visitor.request(adminStep + "navigate/", "POST", { direction: "next" });
assert.match(nextScreen.to, /\/8\/$/);
const paperwork = await visitor.request(nextScreen.to);
assert.match(paperwork.text, /Этап 2 из 11/);
assert.match(paperwork.text, /Ожидает выполнения предыдущего этапа/);
assert.match(paperwork.text, /0 из 11 обязательных этапов выполнено/);
await getRole(visitor, "hr", "/staff/");
assert.equal((await visitor.request(nextScreen.to + "navigate/", "POST", { direction: "next" })).status, 403);
await getRole(visitor, "office", "/employee/checklist/");
assert.match((await visitor.request("/employee/checklist/")).text, /Последний открытый этап: Подписание трудового договора/);
assert.equal((await visitor.request("/employee/steps/")).to, nextScreen.to);
assert.equal((await visitor.request(nextScreen.to + "navigate/", "POST", { direction: "back" })).to, adminStep);
assert.equal((await visitor.request(adminStep + "navigate/", "POST", { direction: "back" })).to, "/employee/checklist/");
await getRole(visitor, "researcher", "/employee/checklist/");
const researchStart = (await visitor.request("/employee/steps/")).to;
const researchNext = (await visitor.request(researchStart + "navigate/", "POST", { direction: "next" })).to;
assert.match(researchNext, /\/3\/$/);
const researchSafety = researchStart.replace(/1\/$/, "7/");
const afterSafety = (await visitor.request(researchSafety + "navigate/", "POST", { direction: "next" })).to;
assert.match(afterSafety, /\/2\/$/);
assert.equal((await visitor.request(researchStart.replace(/1\/$/, "12/") + "navigate/", "POST", { direction: "next" })).to, "/employee/checklist/");
console.log("Step-by-step navigation, saved cursor, optional stage skipping and role restrictions passed.");

const analyticsView = await hr.request("/staff/analytics/");
assert.equal(analyticsView.status, 200);
assert.match(analyticsView.text, /Аналитика оформления/);
assert.match(analyticsView.text, /11 из 11 обязательных этапов выполнено/);
assert.match((await hr.request("/staff/analytics/export/")).headers.get("Content-Type"), /text\/csv/);
assert.equal((await employee.request("/staff/analytics/")).status, 403);
assert.match((await employee.request("/employee/resources/")).text, /Бланки и контакты/);
assert.match((await employee.request("/employee/referral/")).text, /Учебный образец/);
assert.match((await employee.request("/inbox/")).text, /Согласовано/);
assert.equal((await employee.request("/inbox/", "POST", {})).to, "/inbox/");
assert.doesNotMatch((await employee.request("/inbox/")).text, />Новое<\/span>/);

assert.equal((await hr.request("/visits/publish/", "POST", { starts_at: "2030-05-01T11:00", location: "Учебный корпус, кабинет 42" })).to, "/visits/");
const visitListing = await employee.request("/visits/");
assert.match(visitListing.text, /Учебный корпус/);
const slot = /name="slot" value="([^"]+)"/.exec(visitListing.text)[1];
assert.equal((await employee.request("/visits/book/", "POST", { slot, pass: "yes" })).to, "/visits/");
const passGuard = await createDuty("guard", 58);
assert.equal((await hr.request("/visits/accept/", "POST", { slot })).to, "/visits/");
assert.match((await employee.request("/inbox/")).text, /УКО подтвердило время визита/);
assert.match((await passGuard.request("/inbox/")).text, /Новая заявка на разовый пропуск/);
assert.equal((await passGuard.request("/visits/pass/", "POST", { slot })).to, "/visits/");
assert.match((await employee.request("/visits/")).text, /Разовый пропуск|Пропуск в УКО оформлен/);
assert.match((await employee.request("/inbox/")).text, /Разовый пропуск для визита оформлен/);

await getRole(visitor, "department", "/department/");
const departmentView = await visitor.request("/department/");
assert.match(departmentView.text, /Волков Андрей Сергеевич/);
assert.doesNotMatch(departmentView.text, /Морозов Павел Викторович/);
assert.equal((await visitor.request("/department/publish/", "POST", {
  starts_at: "2030-05-02T13:00", title: "Встреча учебной кафедры", agenda: "План работы", meeting_url: "https://example.com/meeting",
})).to, "/department/");
await getRole(visitor, "researcher", "/employee/checklist/");
assert.doesNotMatch((await visitor.request("/department/")).text, /Встреча учебной кафедры/);
await getRole(visitor, "employee", "/employee/checklist/");
assert.match((await visitor.request("/inbox/")).text, /Назначена онлайн-встреча/);
const meetings = await visitor.request("/department/");
const meeting = /name="meeting" value="([^"]+)"/.exec(meetings.text)[1];
assert.equal((await visitor.request("/department/respond/", "POST", { meeting, response: "yes" })).to, "/department/");
assert.match((await visitor.request("/department/")).text, /Участие подтверждено/);
console.log("Analytics, CSV, scoped notices, referral, visit and pass, department meeting and RSVP passed.");

const normalHr = new Browser("192.0.2.81");
assert.equal((await normalHr.request("/sign-in/", "POST", { username: "kadry-demo", password: demoPassword })).to, "/staff/");
const newRecord = await normalHr.request("/staff/new/");
assert.match(newRecord.text, /name="sex"/);
const extraId = /name="submission_id" value="([^"]+)"/.exec(newRecord.text)[1];
const extra = { ...fields, submission_id: extraId, full_name: "Тестовый сотрудник" };
assert.equal((await normalHr.request("/staff/new/", "POST", { ...extra, sex: "", military: "yes" })).status, 400);
assert.doesNotMatch(newRecord.text, /name="military"/);
const maleId = crypto.randomUUID();
assert.equal((await normalHr.request("/staff/new/", "POST", { ...extra, submission_id: maleId, full_name: "Новый мужчина", sex: "M" })).status, 200);
assert.equal(sqlite.prepare("SELECT status FROM onboarding_tasks WHERE employee_id=? AND position=2").get(maleId).status, "waiting");
const female = await normalHr.request("/staff/new/", "POST", { ...extra, sex: "F", military: "yes" });
assert.equal(female.status, 200);
assert.deepEqual(
  { ...sqlite.prepare("SELECT sex,status FROM accounts JOIN onboarding_tasks ON id=employee_id WHERE id=? AND position=2").get(extraId) },
  { sex: "F", status: "skipped" },
);
const militaryDesk = await createDuty("military", 82);
assert.doesNotMatch((await militaryDesk.request("/duties/")).text, /Тестовый сотрудник/);
const militaryPath = `/workflow/${extraId}/2/`;
assert.equal((await militaryDesk.request(militaryPath + "complete/", "POST", { revision: 0 })).status, 404);
const femaleAccount = new Browser("192.0.2.83");
const femaleLogin = /id="issued-login">([^<]+)</.exec(female.text)[1];
const femalePass = /id="issued-password">([^<]+)</.exec(female.text)[1];
await femaleAccount.request("/sign-in/", "POST", { username: femaleLogin, password: femalePass });
await femaleAccount.request("/employee/password/", "POST", {
  old_password: femalePass, new_password: "FemaleFixture!1245", confirmation: "FemaleFixture!1245",
});
assert.match((await femaleAccount.request(militaryPath)).text, /Этот этап не входит в маршрут сотрудника/);
assert.equal((await femaleAccount.request(militaryPath + "upload/", "POST", fileForm(0, "test.pdf"))).status, 403);
assert.equal((await normalHr.request(`/staff/route/${extraId}/sex/`, "POST", { sex: "M", military: "yes" })).status, 303);
assert.equal(sqlite.prepare("SELECT status FROM onboarding_tasks WHERE employee_id=? AND position=2").get(extraId).status, "waiting");
sqlite.prepare("UPDATE onboarding_tasks SET status='done' WHERE employee_id=? AND position=1").run(extraId);
await normalHr.request(`/staff/route/${extraId}/sex/`, "POST", { sex: "M", military: "yes" });
assert.match((await militaryDesk.request("/duties/")).text, /Тестовый сотрудник/);
assert.match((await militaryDesk.request(militaryPath)).text, /Подтвердить выполнение/);
assert.equal((await normalHr.request(`/staff/route/${extraId}/sex/`, "POST", { sex: "M", military: "no" })).status, 303);
assert.match((await militaryDesk.request("/duties/")).text, /Тестовый сотрудник/);
console.log("Required sex field, bypass-proof female exclusion, direct access checks and mandatory male stage passed.");
