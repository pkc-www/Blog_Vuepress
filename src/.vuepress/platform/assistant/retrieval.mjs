const fold = (text) => text.normalize("NFKC").toLowerCase();
const stopWords = new Set(["什么", "怎么", "如何", "为什么", "请问", "解释", "介绍", "一下", "是什么", "的", "与", "和", "是", "中", "为", "the", "of", "how", "what", "is", "and", "an", "a", "in"]);

function termsFor(text) {
  const tokens = new Set();
  for (const word of fold(text).match(/[\p{Script=Han}]+|[a-z0-9]+|[\p{Script=Greek}]+/gu) ?? []) {
    if (stopWords.has(word)) continue;
    if (!/\p{Script=Han}/u.test(word)) {
      tokens.add(word);
      continue;
    }
    const chars = Array.from(word);
    if (chars.length === 1) tokens.add(word);
    for (let i = 1; i < chars.length; i++) {
      const pair = chars[i - 1] + chars[i];
      if (!stopWords.has(pair)) tokens.add(pair);
    }
  }
  return [...tokens].slice(0, 48);
}

function routeKey(path) {
  if (typeof path !== "string" || !path.startsWith("/post/")) return "";
  try { return decodeURI(path); } catch { return ""; }
}

// Titles, course labels and links come from the public chapter manifest.
export function readPassages(corpus, chapters) {
  if (corpus?.version !== 1 || !Array.isArray(corpus.passages)) {
    throw new Error("引文索引格式不兼容，请重新构建或刷新站点。");
  }
  const allowed = new Map(chapters.map((chapter) => [routeKey(chapter.path), chapter]));
  const passages = [];
  for (const item of corpus.passages) {
    const key = routeKey(item?.path);
    const chapter = key && allowed.get(key);
    if (!chapter || typeof item.text !== "string" || !item.text.trim() || typeof item.heading !== "string" ||
        typeof item.anchor !== "string" || /[#\u0000-\u001f]/.test(item.anchor)) continue;
    passages.push({
      path: chapter.path, course: chapter.course, title: chapter.title,
      anchor: item.anchor, heading: item.heading, text: item.text.trim(),
    });
  }
  return passages;
}

function contains(haystack, token) {
  const at = haystack.indexOf(token);
  if (at < 0 || /\p{Script=Han}/u.test(token)) return at;
  // A short acronym such as RC should not match letters embedded in “source”.
  let i = at;
  while (i >= 0) {
    if (!/[a-z0-9]/i.test(haystack.charAt(i - 1)) &&
        !/[a-z0-9]/i.test(haystack.charAt(i + token.length))) return i;
    i = haystack.indexOf(token, i + token.length);
  }
  return -1;
}

export function prepareIndex(passages) {
  return passages.map((passage) => ({
    passage,
    location: fold(passage.course + " " + passage.title),
    heading: fold(passage.heading), body: fold(passage.text),
  }));
}

function excerpt(text, position) {
  const start = Math.max(0, position - 110);
  const end = Math.min(text.length, start + 620);
  return (start ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

export function retrieve(index, question, path = "", limit = 6) {
  const rows = path ? index.filter((row) => row.passage.path === path) : index;
  const tokens = termsFor(question);
  let candidates;
  if (!tokens.length) {
    if (!path || question.trim()) return [];
    candidates = rows.map((row) => ({ row, position: 0 }));
  } else {
    const scores = rows.map((row) => ({ row, score: 0, position: 0, leadWeight: 0 }));
    for (const token of tokens) {
      const matches = [];
      for (const candidate of scores) {
        const { row } = candidate;
        const position = contains(row.body, token);
        const weight = (contains(row.heading, token) >= 0 ? 5 : 0) +
          (contains(row.location, token) >= 0 ? 2 : 0) + (position >= 0 ? 1 : 0);
        if (weight) matches.push({ candidate, weight, position });
      }
      const rarity = Math.log(1 + (rows.length + 1) / (matches.length + 1));
      for (const { candidate, weight, position } of matches) {
        candidate.score += rarity * weight;
        if (position >= 0 && rarity > candidate.leadWeight) {
          candidate.position = position;
          candidate.leadWeight = rarity;
        }
      }
    }
    candidates = scores.filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  }
  const unique = new Set();
  const results = [];
  for (const { row: { passage }, position } of candidates) {
    const key = passage.path + "#" + passage.anchor;
    if (unique.has(key)) continue;
    unique.add(key);
    results.push({ ...passage, text: excerpt(passage.text, position), id: results.length + 1 });
    if (results.length >= limit) break;
  }
  return results;
}
