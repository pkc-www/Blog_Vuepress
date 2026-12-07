import MarkdownIt from "markdown-it";
import { tex } from "@mdit/plugin-tex";
import katex from "katex";

const markdown = new MarkdownIt({ html: false, breaks: true }).use(tex, {
  delimiters: "all",
  mathFence: true,
  render: (math, displayMode) => {
    const rendered = katex.renderToString(math, {
      displayMode, output: "mathml", trust: false, throwOnError: false, strict: "ignore", maxExpand: 300, maxSize: 20,
    });
    return displayMode ? `<div class="katex-display">${rendered}</div>\n` : rendered;
  },
});
const { escapeHtml } = markdown.utils;
const validateLink = markdown.validateLink.bind(markdown);
markdown.validateLink = (url) => /^(https?:\/\/|mailto:)/iu.test(url) && validateLink(url);

// Keep image descriptions without fetching media from chats or model responses.
markdown.renderer.rules.image = (tokens, index) => escapeHtml(tokens[index].content);

export function citationURL(source) {
  try {
    const url = new URL(source.url);
    if (url.origin === "https://pkc-www.github.io" && url.pathname.startsWith("/Blog_Vuepress/post/")) return url.href;
  } catch { /* Stale references can still be displayed as text. */ }
}

markdown.inline.ruler.before("link", "course_citation", (state, silent) => {
  if (state.linkLevel || state.src[state.pos] !== "[") return false;
  const match = /^\[(\d+)\](?![([])/u.exec(state.src.slice(state.pos, state.posMax));
  const url = match && state.env.citations.get(Number(match[1]));
  if (!url) return false;
  if (!silent) {
    const token = state.push("course_citation", "a", 0);
    token.content = match[0];
    token.attrSet("href", url);
  }
  state.pos += match[0].length;
  return true;
});
markdown.renderer.rules.course_citation = (tokens, index) => {
  const token = tokens[index];
  return `<a href="${escapeHtml(token.attrGet("href"))}" target="_blank" rel="noopener noreferrer">${escapeHtml(token.content)}</a>`;
};

export function renderMessage(content, sources = []) {
  return markdown.render(content, { citations: new Map(sources.map((source) => [source.id, citationURL(source)])) });
}
