import { prepareIndex, retrieve } from "./retrieval.mjs";

const site = "https://pkc-www.github.io/Blog_Vuepress";
const publicCitation = ({ id, ref, title, course, heading, text, path, anchor }) => ({
  id, ref, title, course, heading, text, url: site + encodeURI(decodeURI(path)) + (anchor ? "#" + encodeURIComponent(anchor) : ""),
});

export function indexPassages(passages, reference) {
  const entries = passages.map((entry, i) => ({ ...entry, ref: reference(entry, i) }));
  return { index: prepareIndex(entries), byRef: new Map(entries.map((entry) => [entry.ref, entry])) };
}

export async function searchPassages(load, query) {
  const { index, byRef } = await load();
  return retrieve(index, query).map(({ id, ref }) => publicCitation({ ...byRef.get(ref), id }));
}

export async function citationsFor(load, { refs, auto, question, history }) {
  let sources = [];
  if (refs.length) {
    const { byRef } = await load();
    sources = [...new Set(refs)].map((ref) => byRef.get(ref));
    if (sources.some((source) => !source)) throw Object.assign(Error("笔记已重新索引，请重新选择引文。"), { status: 409 });
  } else if (auto === true) {
    try {
      const { index } = await load();
      const previous = history.findLast((entry) => entry.role === "user")?.content ?? "";
      sources = retrieve(index, question + " " + previous.slice(0, 600), "", 4);
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  return sources.map((source, i) => publicCitation({ ...source, id: i + 1 }));
}
