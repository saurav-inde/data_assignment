import { readFile, mkdir, writeFile } from "node:fs/promises";
const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const assets = {};
for (const [path, file, type] of [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"],
  ["/style.css", "style.css", "text/css; charset=utf-8"],
])
  assets[path] = { body: await read(`public/${file}`), type };
const data = await read("lib/data.mjs"),
  handler = (await read("lib/handler.mjs")).replace(/^import[^\n]+\n/, "");
await mkdir(new URL("../dist/server/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../dist/server/index.js", import.meta.url),
  `${data}\n${handler}\nconst handle=createHandler(${await read("service-usage.json")},${JSON.stringify(assets)});\nexport default {fetch:handle};\n`,
);
console.log("Built portable Worker: dist/server/index.js");
