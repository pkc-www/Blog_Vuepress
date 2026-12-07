import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkPublic, checkPublicDependencies } from "../scripts/check-public.mjs";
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
