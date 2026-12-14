import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { load } from "js-yaml";
import { isPublicFrontmatter } from "../src/.vuepress/platform/catalog/publication.mjs";
import { pdfDirectory, pdfFilename } from "../src/.vuepress/platform/pdfs/library.mjs";
import { assertPublishedPdf, readPdfCatalog } from "./check-pdf-library.mjs";

const privateSegment = /^(?:\.assistant-conversations|private(?:[-_ ].*)?|drafts?|research(?:[-_ ].*)?|_资料|_待删除|_备份|私有(?:资料|科研)?|科研资料|草稿)$/iu;
const imageFile = /\.(?:ico|png|jpe?g|gif|webp|avif|svg)$/iu;
const markdown = /^(?:README\.md|post\/README\.md|post\/[^/]+\/[^/]+\.md|review\/README\.md|notes\/[^/]+\.md)$/iu;
const within = (root, file) => {
  const path = relative(root, file);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
};

export async function checkPublic(source = resolve("src")) {
  const root = await realpath(source);
  if ((await lstat(source)).isSymbolicLink()) throw Error("src 必须是实体目录。");
  const pdfPrefix = `.vuepress/public/${pdfDirectory}/`;
  const listedPdfs = new Map(
    (await readPdfCatalog(root)).filter(({ url }) => !url).map(({ id, sha256 }) => [pdfPrefix + pdfFilename(id), sha256]),
  );
  async function visit(dir, prefix = "") {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = `${prefix}${entry.name}`;
      const path = resolve(dir, entry.name);
      if (entry.name === ".avalanche-research.json" || entry.name.startsWith(".assistant-settings.json")) {
        throw Error(`私有工作区和模型设置必须位于仓库外：${file}`);
      }
      if (entry.isSymbolicLink()) throw Error(`公开内容不能包含符号链接：${file}`);
      if (privateSegment.test(entry.name.replace(/\.md$/iu, ""))) throw Error(`请将私有内容移出 src：${file}`);
      if (entry.isDirectory()) {
        if (file === ".vuepress") {
          const publicPath = resolve(path, "public");
          const info = await lstat(publicPath).catch((error) => {
            if (error.code !== "ENOENT") throw error;
          });
          if (info?.isSymbolicLink()) throw Error("公开静态资源目录不能是符号链接。");
          if (info) await visit(publicPath, ".vuepress/public/");
        } else if (entry.name !== "__pycache__") await visit(path, file + "/");
        continue;
      }
      if (file.startsWith(".vuepress/public/")) {
        if (file.startsWith(pdfPrefix)) {
          if (!listedPdfs.has(file)) throw Error(`请先将公开 PDF 加入资料库清单：${file}`);
          await assertPublishedPdf(path, listedPdfs.get(file));
          listedPdfs.delete(file);
          continue;
        }
        if (file.startsWith(".vuepress/public/knowledge/") || !imageFile.test(file)) {
          throw Error(`静态目录只接收公开图片：${file}`);
        }
        continue;
      }
      if (/\.(?:md|markdown)$/iu.test(file) && !markdown.test(file)) throw Error(`未声明的发布路径：${file}`);
      if (!markdown.test(file)) continue;
      const raw = await readFile(path, "utf8");
      const fm = raw.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u);
      if (fm && !isPublicFrontmatter(load(fm[1]) ?? {})) throw Error(`请将未公开文稿移出 src：${file}`);
    }
  }
  await visit(root);
  if (listedPdfs.size) throw Error(`缺少资料库文件：${[...listedPdfs.keys()].join("、")}`);
  return root;
}

// VuePress records files read by its Markdown include/code plugins.
export async function checkPublicDependencies(root, dependencies, source) {
  for (const value of dependencies) {
    const file = await realpath(resolve(root, value));
    const parts = relative(root, file).split(sep);
    if (!within(root, file) || parts.some((part) => privateSegment.test(part)) ||
      parts[0] !== "post") throw Error(`公开笔记引用了课程目录以外的文件：${source}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  await checkPublic();
  console.log("公开源目录检查通过");
}
