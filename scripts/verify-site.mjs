import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "cheerio/slim";
import { checkPdfOutput, readPdfCatalog } from "./check-pdf-library.mjs";

const dist = "src/.vuepress/dist";
const read = (path) => readFile(join(dist, path), "utf8");
const files = await readdir(join(dist, "knowledge"));
assert.deepEqual(files.sort(), ["catalog.json", "passages.json", "sources"]);
const catalog = JSON.parse(await read("knowledge/catalog.json"));
const corpus = JSON.parse(await readFile("src/.vuepress/.cache/private-assistant-corpus.json", "utf8"));
assert.equal(catalog.version, 1);
assert.equal(corpus.version, 1);
assert.ok(catalog.chapters.length && corpus.passages.length, "Empty course corpus");
const publicCorpus = JSON.parse(await read("knowledge/passages.json"));
const digest = (passages) => createHash("sha256").update(JSON.stringify(passages.map((passage) => JSON.stringify(passage)).sort())).digest("hex");
assert.equal(publicCorpus.version, 1);
assert.equal(digest(publicCorpus.passages), digest(corpus.passages), "Public and local indexes must contain the same published passages");
const routes = new Map();
let snapshots = 0;
for (const ch of catalog.chapters) {
  assert.match(ch.source, /^src\/post\/[^/]+\/[^/]+\.md$/u);
  assert.match(ch.path, /^\/post\/[^/]+\/[^/]+\.html$/u);
  assert.ok(!routes.has(ch.path), "Duplicate chapter path");
  const $ = load(await read(decodeURI(ch.path).slice(1)));
  const ids = new Set($("[vp-content] h1[id], [vp-content] h2[id], [vp-content] h3[id], [vp-content] h4[id], [vp-content] h5[id], [vp-content] h6[id]")
    .toArray().map((node) => node.attribs.id));
  routes.set(ch.path, ids);
  const sourceName = ch.source.slice("src/post/".length);
  assert.equal(await read(`knowledge/sources/${sourceName}`), await readFile(ch.source, "utf8"), ch.source);
  snapshots++;
}
const snapshotsOnDisk = (await readdir(join(dist, "knowledge/sources"), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
assert.equal(snapshotsOnDisk.length, snapshots);
for (const p of corpus.passages) {
  assert.ok(routes.has(p.path) && p.text.trim(), `Unknown or empty passage: ${p.path}`);
  if (p.anchor) assert.ok(routes.get(p.path).has(p.anchor), `Missing citation: ${p.path}#${p.anchor}`);
}
const editor = await read("notes/editor.html");
assert.match(editor, /note-tools/);
assert.match(editor, /\/Blog_Vuepress\/assets\//);
assert.match(await read("notes/ask.html"), /assistant-blog/);
assert.match(await read("notes/pdfs.html"), /class="pdf-library"/);
await checkPdfOutput(dist, await readPdfCatalog("src"));
for (const path of ["assistant", "assistant.js", "research", "workspace.js", "api", ".assistant-settings.json", ".assistant-conversations"]) {
  await assert.rejects(access(join(dist, path)), { code: "ENOENT" });
}
console.log(`已核验 ${routes.size} 篇公开编辑快照和 ${corpus.passages.length} 段公开课程引文。科研页面、后端接口和本机数据位于静态站点之外。`);
