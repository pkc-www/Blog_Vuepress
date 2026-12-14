import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkPublic, checkPublicDependencies } from "../scripts/check-public.mjs";
import { checkPdfOutput, resolvePdfChapters } from "../scripts/check-pdf-library.mjs";
import { pdfSourceUrl, pdfsForCourse } from "../src/.vuepress/platform/pdfs/library.mjs";
import { buildKnowledge, importedImages, readSections } from "../src/.vuepress/platform/catalog/build.mjs";

test("renders real anchors and TeX into the public index", () => {
  const html = '<h2 id="实际锚点">收敛域</h2><p>令 <span class="katex-mathml"><annotation>s=1</annotation></span><span class="katex-html">duplicate</span></p><PeRectifierLab :a="2" /><p>下一段</p><h2 id="第二节">第二节</h2><PeRectifierLab />';
  const sections = readSections(html);
  assert.equal(sections[1].text, "令 $s=1$ 下一段");
  assert.equal(sections[2].slug, "第二节");
  const note = { frontmatter: { title: "公开" }, path: "/post/课程/章节.html", filePathRelative: "post/课程/章节.md", title: "公开", content: "正文\r\n", contentRendered: html };
  const { assets, passages } = buildKnowledge([note]);
  assert.equal(assets.get("sources/课程/章节.md"), note.content);
  assert.deepEqual(JSON.parse(assets.get("passages.json")), { version: 1, passages });
  assert.equal(passages[0].anchor, "实际锚点");
  assert.throws(() => buildKnowledge([{ ...note, frontmatter: { visibility: "private" } }]), /未公开/);
});

test("rejects drafts, leaked static formats and includes outside public courses", async () => {
  const parent = await mkdtemp(join(tmpdir(), "avalanche-boundary-"));
  const root = join(parent, "src");
  try {
    await mkdir(join(root, "post/课程"), { recursive: true });
    const note = join(root, "post/课程/笔记.md");
    await writeFile(note, "---\ntitle: 公开\n---\n");
    await checkPublic(root);
    await writeFile(note, "---\ndraft: true\n---\n");
    await assert.rejects(checkPublic(root), /未公开/);
    await writeFile(note, "---\ntitle: 公开\n---\n");
    await mkdir(join(root, ".vuepress/public"), { recursive: true });
    await writeFile(join(root, ".vuepress/public/private.json"), "{}");
    await assert.rejects(checkPublic(root), /公开图片/);
    const secret = join(parent, "secret.txt");
    await writeFile(secret, "fixture");
    await assert.rejects(checkPublicDependencies(root, [secret], note), /课程目录/);
    const imageRefs = importedImages('<img src="@source/../secret.txt"><img src="https://example.com/a.png">');
    assert.deepEqual(imageRefs, ["../secret.txt"]);
    await assert.rejects(checkPublicDependencies(root, imageRefs, note), /课程目录/);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

test("only listed PDFs may enter the site and chapter references must match the course", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "avalanche-pdfs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifest = join(root, ".vuepress/platform/pdfs");
  const files = join(root, ".vuepress/public/course-pdfs");
  await mkdir(manifest, { recursive: true });
  await mkdir(files, { recursive: true });
  const sample = "%PDF-1.7\n";
  const sha256 = createHash("sha256").update(sample).digest("hex");
  const entry = { id: "intro", course: "课程", title: "第一讲课件", type: "slides", chapter: "/post/课程/第一讲.html", sha256 };
  const fixture = join(files, "intro.pdf");
  await writeFile(fixture, sample);
  await assert.rejects(checkPublic(root), /先将公开 PDF/);
  await writeFile(join(manifest, "catalog.json"), JSON.stringify([entry]));
  await checkPublic(root);
  const chapter = { course: "课程", path: encodeURI(entry.chapter), title: "第一讲" };
  assert.deepEqual(pdfsForCourse([entry], encodeURI("/post/课程/")), [entry]);
  assert.deepEqual(pdfsForCourse([entry], "/post/其他课程/"), []);
  assert.deepEqual(resolvePdfChapters([entry], [chapter]), [{ ...entry, chapter: chapter.path, chapterTitle: "第一讲" }]);
  assert.throws(() => resolvePdfChapters([{ ...entry, chapter: "/post/课程/第二讲.html" }], [chapter]), /章节不存在/);
  await checkPdfOutput(join(root, ".vuepress/public"), [entry]);
  await writeFile(join(files, "draft.pdf"), "%PDF-1.7\n");
  await assert.rejects(checkPdfOutput(join(root, ".vuepress/public"), [entry]), /未在资料库清单中声明/);
  await rm(join(files, "draft.pdf"));
  await writeFile(fixture, sample + "modified");
  await assert.rejects(checkPublic(root), /发布清单不一致/);
  await writeFile(fixture, "not a PDF");
  await assert.rejects(checkPublic(root), /必须为 PDF/);
  await rm(fixture);
  await assert.rejects(checkPublic(root), /缺少资料库文件/);

  // External object-storage PDFs (e.g. Cloudflare R2) require HTTPS URL + positive bytes and must not ship local copies.
  const external = { ...entry, url: "https://pub-example.r2.dev/course-pdfs/intro.pdf", bytes: sample.length };
  await writeFile(join(manifest, "catalog.json"), JSON.stringify([external]));
  await checkPublic(root);
  await checkPdfOutput(join(root, ".vuepress/public"), [external]);
  assert.equal(pdfSourceUrl(external, (p) => "/base" + p), external.url);
  assert.equal(pdfSourceUrl(entry, (p) => "/base" + p), "/base/course-pdfs/intro.pdf");
  await writeFile(fixture, sample);
  await assert.rejects(checkPublic(root), /先将公开 PDF/);
  await rm(fixture);
  await writeFile(join(manifest, "catalog.json"), JSON.stringify([{ ...external, url: "http://insecure.example/a.pdf" }]));
  await assert.rejects(checkPublic(root), /HTTPS PDF/);
});
