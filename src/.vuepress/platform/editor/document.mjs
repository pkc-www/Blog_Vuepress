export const REPO = "pkc-www/Blog_Vuepress";
export const BRANCH = "main";
export const ROOT = "src/post/";
const invalidName = /[\\/:*?"<>|%#\u0000-\u001f]/u;
const validSegment = (name) => name && !invalidName.test(name) && !name.startsWith(".") && !/[. ]$/.test(name);

export function validSource(source, courses) {
  if (typeof source !== "string" || !source.startsWith(ROOT)) return false;
  const parts = source.slice(ROOT.length).split("/");
  return parts.length === 2 && parts.every(validSegment) && courses.includes(parts[0])
    && parts[1].endsWith(".md") && !/^(?:readme|index)\.md$/i.test(parts[1]);
}

export function newSource(course, title, courses) {
  const name = title.trim();
  if (!validSegment(name) || name.length > 90 || /^(?:readme|index)$/i.test(name))
    throw Error("请输入 1–90 字的文章名，避开 README、index、路径符号和隐藏文件名。");
  const source = ROOT + course + "/" + name + ".md";
  if (!validSource(source, courses)) throw Error("请选择公开课程。");
  return source;
}

export function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export function makeDraft(source, text, baseText, baseSha = null) {
  return { source, text, baseText, baseSha, assets: [], revision: null };
}

export function restoreLineEndings(previous, input) {
  return previous.includes("\r\n") ? input.replace(/\r?\n/g, "\r\n") : input;
}

export function referencedAssets(draft) {
  return draft.assets.filter((asset) => draft.text.includes(asset.relative));
}

// Clipboard MIME metadata is supplied by the browser. Keep only known raster signatures.
export async function prepareImage(blob) {
  if (!(blob instanceof Blob) || blob.size > 8 * 1024 * 1024) throw Error("单张图片上限为 8 MB。");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const starts = (...header) => header.every((n, i) => bytes[i] === n);
  const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
  let extension;
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) extension = "png";
  else if (starts(255, 216, 255)) extension = "jpg";
  else if (["GIF87a", "GIF89a"].includes(ascii(0, 6))) extension = "gif";
  else if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") extension = "webp";
  else throw Error("请选择 PNG、JPEG、GIF 或 WebP 图片。");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
  const relative = "./图片/clipboard-" + id + "." + extension;
  return { relative, blob: new Blob([bytes], { type: "image/" + (extension === "jpg" ? "jpeg" : extension) }) };
}
