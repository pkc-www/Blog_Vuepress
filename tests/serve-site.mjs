import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { once } from "node:events";
import { extname, resolve, sep } from "node:path";

const root = resolve("src/.vuepress/dist");
const base = "/Blog_Vuepress/";
const types = {
  ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8",
  ".md": "text/plain; charset=utf-8", ".json": "application/json", ".xml": "text/xml",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2",
  ".pdf": "application/pdf", ".wasm": "application/wasm",
};
async function siteFile(req, res) {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (!pathname.startsWith(base)) throw Error();
    let file = resolve(root, decodeURIComponent(pathname.slice(base.length)));
    if (file !== root && !file.startsWith(root + sep)) throw Error();
    if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
    const info = await stat(file);
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
    res.setHeader("Content-Length", info.size);
    if (req.method === "HEAD") res.end();
    else createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end("Not found");
  }
}

export default async function serveSite() {
  const server = createServer(siteFile).listen(Number(process.env.AVALANCHE_TEST_PORT ?? 4173), "127.0.0.1");
  await once(server, "listening");
  return () => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
}
