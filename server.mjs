import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHandler } from "./lib/handler.mjs";
const raw = JSON.parse(
  await readFile(new URL("./service-usage.json", import.meta.url), "utf8"),
);
const assets = {};
for (const [path, file, type] of [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"],
  ["/style.css", "style.css", "text/css; charset=utf-8"],
])
  assets[path] = {
    body: await readFile(new URL(`./public/${file}`, import.meta.url), "utf8"),
    type,
  };
const handle = createHandler(raw, assets),
  port = Number(process.env.PORT) || 3000,
  host = process.env.HOST || "127.0.0.1";
createServer(async (req, res) => {
  try {
    const response = await handle(
      new Request(`http://localhost:${port}${req.url}`, { method: req.method }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Unexpected server error");
  }
}).listen(port, host, () =>
  console.log(`Service Pulse: http://localhost:${port}`),
);
