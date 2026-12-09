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
  cookie = "";
  constructor(ip) { this.ip = ip; }
  async request(path, method = "GET", data, requestOrigin = origin) {
    const headers = { Cookie: this.cookie, "CF-Connecting-IP": this.ip };
    if (method === "POST") headers.Origin = requestOrigin;
    const body = data instanceof FormData ? data : data ? new URLSearchParams(data) : undefined;
    const response = await worker.fetch(new Request(origin + path, { method, headers, body }), env);
    const cookie = response.headers.get("set-cookie");
    if (cookie) this.cookie = cookie.split(";")[0];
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
const fields = { full_name: "Демо Тест", department: "Кафедра Тест", route_type: "faculty", military: "no", submission_id: submissionId };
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
