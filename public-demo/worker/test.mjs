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
const env = { DB, HR_PASSWORD_HASH: `${salt.toString("hex")}:${hash.toString("hex")}` };

class Browser {
  cookie = "";
  constructor(ip) { this.ip = ip; }
  async request(path, method = "GET", data, requestOrigin = origin) {
    const headers = { Cookie: this.cookie, "CF-Connecting-IP": this.ip };
    if (method === "POST") headers.Origin = requestOrigin;
    const body = data ? new URLSearchParams(data) : undefined;
    const response = await worker.fetch(new Request(origin + path, { method, headers, body }), env);
    const cookie = response.headers.get("set-cookie");
    if (cookie) this.cookie = cookie.split(";")[0];
    return { status: response.status, to: response.headers.get("Location"), text: await response.text() };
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
