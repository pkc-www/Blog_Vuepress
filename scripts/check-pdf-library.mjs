import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { chapterKey, pdfDirectory, pdfFilename, pdfTypes } from "../src/.vuepress/platform/pdfs/library.mjs";

export async function readPdfCatalog(source) {
  const path = join(source, ".vuepress", "platform", "pdfs", "catalog.json");
  const contents = await readFile(path, "utf8").catch((error) => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  });
  const documents = JSON.parse(contents);
  if (!Array.isArray(documents)) throw Error("PDF 资料清单必须是数组。");
  const seen = new Set();
  for (const document of documents) {
    const { id, course, type, title, chapter, sha256, url, bytes } = document ?? {};
    if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id) || seen.has(id)) {
      throw Error("PDF 资料 ID 必须唯一，并使用小写字母、数字或连字符。");
    }
    if (typeof course !== "string" || !course.trim() || typeof title !== "string" || !title.trim() ||
        typeof type !== "string" || !Object.hasOwn(pdfTypes, type) || (chapter !== undefined && !chapterKey(chapter)) ||
        Object.keys(document).some((key) => !["id", "course", "type", "title", "chapter", "sha256", "url", "bytes"].includes(key))) {
      throw Error(`PDF 资料「${id}」的课程、标题、类型或章节路径无效。`);
    }
    if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(sha256)) {
      throw Error(`PDF 资料「${id}」缺少发布版校验值，请使用 npm run pdf:import 导入。`);
    }
    if (url !== undefined) {
      if (typeof url !== "string" || !/^https:\/\/[^\s]+\.pdf$/iu.test(url)) {
        throw Error(`PDF 资料「${id}」的外部链接必须为 HTTPS PDF 地址。`);
      }
      if (!Number.isInteger(bytes) || bytes <= 0) {
        throw Error(`PDF 资料「${id}」使用外部链接时必须声明正整数文件大小（bytes）。`);
      }
    } else if (bytes !== undefined && (!Number.isInteger(bytes) || bytes <= 0)) {
      throw Error(`PDF 资料「${id}」的文件大小（bytes）无效。`);
    }
    seen.add(id);
  }
  return documents;
}

export function resolvePdfChapters(documents, chapters) {
  const courses = new Set(chapters.map(({ course }) => course));
  const byPath = new Map(chapters.map((chapter) => [chapterKey(chapter.path), chapter]));
  return documents.map((document) => {
    if (!courses.has(document.course)) throw Error(`PDF 资料「${document.id}」对应的课程不存在。`);
    if (!document.chapter) return document;
    const chapter = byPath.get(chapterKey(document.chapter));
    if (!chapter || chapter.course !== document.course) throw Error(`PDF 资料「${document.id}」对应的章节不存在或不在所选课程中。`);
    return { ...document, chapter: chapter.path, chapterTitle: chapter.title };
  });
}

export async function assertPublishedPdf(path, sha256) {
  const file = await open(path, "r");
  try {
    const header = Buffer.alloc(5);
    await file.read(header);
    if (header.toString("ascii") !== "%PDF-") throw Error("公开资料必须为 PDF 文件。");
  } finally { await file.close(); }
  if ((await stat(path)).size > 95 * 1024 * 1024) throw Error(`PDF 发布版超过 95 MiB：${path}`);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest("hex") !== sha256) throw Error(`PDF 与带水印的发布清单不一致：${path}`);
}

export async function checkPdfOutput(dist, documents) {
  const expected = new Map(
    documents.filter(({ url }) => !url).map(({ id, sha256 }) => [`${pdfDirectory}/${pdfFilename(id)}`, sha256]),
  );
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!/\.pdf$/iu.test(entry.name)) continue;
    const path = relative(dist, join(entry.parentPath, entry.name)).split(sep).join("/");
    if (!entry.isFile() || !expected.has(path)) throw Error(`发现未在资料库清单中声明的发布文件：${path}`);
    await assertPublishedPdf(join(entry.parentPath, entry.name), expected.get(path));
    expected.delete(path);
  }
  if (expected.size) throw Error(`缺少资料库文件：${[...expected.keys()].join("、")}`);
}
