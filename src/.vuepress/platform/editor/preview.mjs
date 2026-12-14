import MarkdownIt from "markdown-it";
import { imgSize } from "@mdit/plugin-img-size";
import { tex } from "@mdit/plugin-tex";
import katex from "katex";

const md = new MarkdownIt({ html: false }).use(imgSize).use(tex, {
  render: (math, displayMode) => katex.renderToString(math, { displayMode, trust: false, throwOnError: false, strict: "ignore" }),
});
const escape = md.utils.escapeHtml;
md.renderer.rules.image = (tokens, i, options, env) => {
  const image = tokens[i];
  const src = env.image?.(md.utils.unescapeAll(image.attrGet("src") ?? ""));
  const w = image.attrGet("width");
  const h = image.attrGet("height");
  const dims = (w ? ' width="' + escape(w) + '"' : "") + (h ? ' height="' + escape(h) + '"' : "");
  return src ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + escape(src) + '" alt="' + escape(image.content) + '"' + dims + '>'
    : '<span>〔图片 · ' + escape(image.content || "未载入") + '〕</span>';
};
// Links in the manuscript are text while editing. Clicking a paragraph opens its source.
md.renderer.rules.link_open = () => '<span class="note-link">';
md.renderer.rules.link_close = () => "</span>";

const yamlHeader = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
export function blocksOf(text) {
  const front = text.match(yamlHeader)?.[0] ?? "";
  const body = text.slice(front.length);
  const starts = [0];
  for (const match of body.matchAll(/\r\n|\n|\r/g)) starts.push(match.index + match[0].length);
  const breaks = new Set([0, front.length, text.length]);
  for (const token of md.parse(body, {})) {
    if (token.level === 0 && token.map) breaks.add(front.length + starts[token.map[0]]);
  }
  const offsets = [...breaks].sort((a, b) => a - b);
  return offsets.slice(1).map((end, i) => text.slice(offsets[i], end)).filter(Boolean);
}

export function renderBlock(text, image) {
  if (yamlHeader.test(text)) return "<pre>" + escape(text.trimEnd()) + "</pre>";
  return md.render(text, { image });
}
