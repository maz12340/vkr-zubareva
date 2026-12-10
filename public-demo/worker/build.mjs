import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => readFile(resolve(project, path), "utf8");
const [source, routes, css, script, workflow, demo, employeeUi, engagement] = await Promise.all([
  read("worker/index.js"), read("worker/routes.json"), read("worker/app.css"), read("worker/copy.js"), read("worker/workflow.js"), read("worker/demo.js"), read("worker/employee-ui.js"), read("worker/engagement.js"),
]);
const assets = { ROUTE_DATA: JSON.stringify(JSON.parse(routes)), APP_CSS: JSON.stringify(css), COPY_SCRIPT: JSON.stringify(script) };
const output = resolve(project, "dist");
await Promise.all([mkdir(resolve(output, "server"), { recursive: true }), mkdir(resolve(output, ".openai"), { recursive: true })]);
await Promise.all([
  writeFile(resolve(output, "server/index.js"), source.replace(/\b(ROUTE_DATA|APP_CSS|COPY_SCRIPT)\b/g, marker => assets[marker]) + "\n" + workflow + "\n" + demo + "\n" + employeeUi + "\n" + engagement),
  copyFile(resolve(project, ".openai/hosting.json"), resolve(output, ".openai/hosting.json")),
  cp(resolve(project, "drizzle"), resolve(output, "drizzle"), { recursive: true }),
]);
