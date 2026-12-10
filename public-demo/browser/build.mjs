import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = new URL("../", import.meta.url);
const require = createRequire(import.meta.url);
const read = path => readFile(new URL(path, project), "utf8");
const modules = ["index", "workflow", "demo", "employee-ui", "engagement"];
const migrations = (await readdir(new URL("drizzle/", project)))
  .filter(name => name.endsWith(".sql")).sort();
const [workerSources, schema, css, routes, pageScript, database, app, sqlite, sqliteWasm, sqliteLicense] = await Promise.all([
  Promise.all(modules.map(name => read(`worker/${name}.js`))),
  Promise.all(migrations.map(name => read(`drizzle/${name}`))),
  read("worker/app.css"), read("worker/routes.json"), read("worker/copy.js"),
  read("browser/database.js"), read("browser/app.js"),
  readFile(require.resolve("sql.js/dist/sql-wasm.js"), "utf8"),
  readFile(require.resolve("sql.js/dist/sql-wasm.wasm")),
  readFile(resolve(dirname(require.resolve("sql.js/dist/sql-wasm.js")), "../LICENSE"), "utf8"),
]);
const assets = { ROUTE_DATA: JSON.stringify(JSON.parse(routes)), APP_CSS: JSON.stringify(css), COPY_SCRIPT: JSON.stringify(pageScript) };
workerSources[0] = workerSources[0]
  .replace(/\b(ROUTE_DATA|APP_CSS|COPY_SCRIPT)\b/g, marker => assets[marker])
  .replace("export default {", "const worker = {");
const script = [sqlite, `const databaseBinary = ${JSON.stringify(sqliteWasm.toString("base64"))};`,
  `const migrations = ${JSON.stringify(schema)};`,
  "function createWorker(Response) {", ...workerSources, "return worker; }",
  `function initializePageControls() {\n${pageScript}\n}`, database, app].join("\n");
const output = resolve(process.argv[2] ?? fileURLToPath(new URL("../dist-html/", import.meta.url)));
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "index.html"), `<!doctype html>
<html lang="ru">
<!-- sql.js\n${sqliteLicense}-->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Интерактивная демонстрация системы онбординга сотрудников Финансового университета">
<title>Онбординг сотрудника · HTML-демо</title>
<link rel="icon" href="data:,">
<style>${css}
.html-demo-info { max-width: 76rem; margin: 0.75rem auto; padding: 0 1rem; text-align: center; font-size: 0.875rem; }
.html-demo-loading { padding: 2rem; }
</style>
</head>
<body>
<main class="container html-demo-loading" id="app-startup">
  <h1>Онбординг сотрудника</h1><p role="status">Загружается HTML-демо…</p>
  <noscript>Для работы интерактивного чек-листа включите JavaScript в браузере.</noscript>
</main>
<script>${script.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>\n`);
console.log(`HTML-демо собрано в ${resolve(output, "index.html")}`);
