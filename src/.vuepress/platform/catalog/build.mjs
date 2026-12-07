import { load } from "cheerio/slim";
import { isPublicFrontmatter } from "./publication.mjs";

export function assertPublicPage(page) {
  if (!isPublicFrontmatter(page.frontmatter)) {
    throw new Error(`公开站点包含未公开文稿，请将其移出 src：${page.filePathRelative}`);
  }
}

export function importedImages(html) {
  const $ = load(html, { xml: { xmlMode: false, recognizeSelfClosing: true } });
  const references = new Set();
  $("img[src],img[srcset],source[srcset]").each((_, node) => {
    const values = [$(node).attr("src") ?? "", ...($(node).attr("srcset") ?? "").split(",").map((entry) => entry.trim().split(/\s+/u)[0])];
    for (const value of values) {
      if (value.startsWith("@source/")) references.add(value.slice("@source/".length).split(/[?#]/u)[0]);
    }
  });
  return [...references];
}

// Parse VuePress output once. Its real HTML IDs also handle repeated headings,
// explicit Markdown anchors, translated titles and formula markup.
export function readSections(html) {
  const $ = load(html, { xml: { xmlMode: false, recognizeSelfClosing: true, lowerCaseTags: false } });
  $("script,style,.katex-html,.line-numbers,.line-numbers-wrapper,button").remove();
  $(".katex-mathml").each((_, el) => {
    const tex = $(el).find("annotation").text();
    $(el).text(tex ? ` $${tex}$ ` : $(el).text());
  });
  const sections = [{ title: "", slug: "", text: [] }];
  const walk = (node) => {
    const current = sections.at(-1);
    if (node.type === "text") { current.text.push(node.data); return; }
    if (/^h[1-6]$/.test(node.name) && node.attribs.id) {
      sections.push({ title: $(node).text().trim(), slug: node.attribs.id, text: [] });
      return;
    }
    if (/^(?:p|li|tr|td|th|pre|br|div|blockquote)$/.test(node.name)) current.text.push("\n");
    node.children?.forEach(walk);
  };
  $.root().contents().each((_, node) => walk(node));
  return sections.map((s) => ({ ...s, text: s.text.join("").replace(/\s+/gu, " ").trim() }));
}

export function buildKnowledge(pages) {
  const chapters = [];
  const passages = [];
  const assets = new Map();
  const courseInfo = new Map();
  for (const page of pages) {
    if (!page.filePathRelative) continue;
    assertPublicPage(page);
    const course = /^post\/([^/]+)\/README\.md$/i.exec(page.filePathRelative)?.[1];
    if (course) courseInfo.set(course, page);
  }
  for (const page of pages) {
    const match = /^post\/([^/.][^/]*)\/([^/.][^/]*)\.md$/i.exec(page.filePathRelative ?? "");
    if (!match || /^(?:README|index)$/i.test(match[2])) continue;
    const course = match[1];
    const info = courseInfo.get(course);
    const fm = page.frontmatter;
    const sections = readSections(page.contentRendered);
    const chapter = {
      path: page.path, title: page.title, course, source: `src/${page.filePathRelative}`,
      order: fm.order ?? 99, courseOrder: info?.frontmatter.dir?.order ?? 99,
    };
    chapters.push(chapter);
    assets.set(`sources/${page.filePathRelative.slice("post/".length)}`, page.content);
    for (const section of sections) {
      const text = section.text || (section.slug ? "" : (typeof fm.description === "string" ? fm.description : ""));
      // Keep every part of long sections and keep its citation attached.
      for (let start = 0; start < text.length; start += 960) {
        passages.push({ path: page.path, anchor: section.slug, title: page.title, course,
          heading: section.title || page.title, text: text.slice(start, start + 960) });
      }
    }
  }
  chapters.sort((a, b) => a.courseOrder - b.courseOrder || a.course.localeCompare(b.course, "zh") ||
    a.order - b.order || a.title.localeCompare(b.title, "zh"));
  const manifest = chapters.map(({ path, title, course, source }) => ({ path, title, course, source }));
  assets.set("catalog.json", JSON.stringify({ version: 1, chapters: manifest }));
  assets.set("passages.json", JSON.stringify({ version: 1, passages }));
  return { chapters: manifest, passages, assets };
}
