import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const read = name => readFile(new URL(name, import.meta.url), "utf8");
const [shell, vendor, app] = await Promise.all(["shell.html", "vendor.js", "app.js"].map(read));
const output = resolve(process.argv[2] ?? "dist-html");
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "index.html"), shell.replace("<!--ONBOARDING_JS-->", () => vendor + app));
