import { BRANCH, REPO, encodePath, prepareImage, referencedAssets, validSource } from "./document.mjs";
import { load } from "js-yaml";
import { isPublicFrontmatter } from "../catalog/publication.mjs";

const editorOwnerId = 182774016; // pkc-www
const repoPath = "/repos/" + REPO;

function assertPublicText(text) {
  if (!text.trim()) throw Error("不能公开提交空文稿。");
  if (!/^\uFEFF?---[ \t]*\r?\n/.test(text)) return;
  const header = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m.exec(text);
  if (!header) throw Error("文章头部 YAML 尚未闭合。");
  const fm = load(header[1]) ?? {};
  if (typeof fm !== "object" || Array.isArray(fm)) throw Error("文章头部必须是 YAML 映射。");
  if (!isPublicFrontmatter(fm)) throw Error("这篇草稿标记为非公开，只可本地编辑或导出。");
}

function bytesToBase64(bytes) {
  let result = "";
  for (let start = 0; start < bytes.length; start += 8192)
    result += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(result);
}

function decodeBase64(value) {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)));
}

function api(token, transport) {
  return async (path, method = "GET", data, allowMissing = false) => {
    const response = await transport("https://api.github.com" + path, {
      method, redirect: "error", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
      headers: { Accept: "application/vnd.github+json", ...(token && { Authorization: "Bearer " + token }),
        ...(data && { "Content-Type": "application/json" }) },
      ...(data && { body: JSON.stringify(data) }),
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) {
      if ([409, 422].includes(response.status)) throw Error("分支已变动或拒绝直接提交。请重新核对 GitHub 版本，草稿已保留。");
      if ([401, 403].includes(response.status)) throw Error("GitHub 拒绝访问，请检查令牌有效期、Contents 权限及 API 配额。");
      throw Error("GitHub 返回 HTTP " + response.status + "。");
    }
    return response.json();
  };
}

const forRepo = (request) => (path, ...options) => request(repoPath + path, ...options);

export async function verifyEditorOwner(token, transport = fetch) {
  const credential = token.trim();
  if (!credential) throw Error("请填写 GitHub 个人访问令牌。");
  const request = api(credential, transport);
  const user = await request("/user");
  if (user.id !== editorOwnerId) throw Error("笔记编辑器仅向 GitHub 账号 pkc-www 开放。");
  const repository = await request(repoPath);
  if (repository.permissions?.push !== true) throw Error("该令牌需要 Blog_Vuepress 的 Contents 读写权限。");
  return forRepo(request);
}

function assertSource(source, courses) {
  if (!validSource(source, courses)) throw Error("仅可编辑所选公开课程内的 Markdown 文章。");
}

async function readFile(request, source, ref) {
  const meta = await request("/contents/" + encodePath(source) + "?ref=" + encodeURIComponent(ref), "GET", undefined, true);
  if (!meta) return null;
  if (meta.type !== "file") throw Error("远端路径不是文件。");
  const blob = meta.encoding === "base64" ? meta : await request("/git/blobs/" + meta.sha);
  return { sha: meta.sha, text: decodeBase64(blob.content) };
}

export async function remoteVersion(source, courses, token = "", transport = fetch) {
  assertSource(source, courses);
  return readFile(forRepo(api(token.trim(), transport)), source, BRANCH);
}

const normalizeEol = (text) => text.replace(/\r\n/g, "\n");

export async function publishDraft(draft, courses, token, transport = fetch) {
  assertSource(draft.source, courses);
  assertPublicText(draft.text);
  const request = await verifyEditorOwner(token, transport);
  const head = (await request("/git/ref/heads/" + BRANCH)).object.sha;
  const current = await readFile(request, draft.source, head);
  const baseMatches = draft.baseText === null ? current === null : current !== null
    && (draft.baseSha ? current.sha === draft.baseSha : normalizeEol(current.text) === normalizeEol(draft.baseText));
  if (!baseMatches) throw Error("文章与草稿的起始版本不同。请导出当前草稿，再对照 GitHub 最新版合并。");
  const assets = referencedAssets(draft);
  const commit = await request("/git/commits/" + head);
  const tree = [];
  for (const asset of assets) {
    const checked = await prepareImage(asset.blob);
    if (asset.relative !== checked.relative) throw Error("草稿附件路径与图片内容不匹配。");
    const blob = await request("/git/blobs", "POST", { content: bytesToBase64(new Uint8Array(await asset.blob.arrayBuffer())), encoding: "base64" });
    tree.push({ path: draft.source.slice(0, draft.source.lastIndexOf("/") + 1) + checked.relative.slice(2), mode: "100644", type: "blob", sha: blob.sha });
  }
  const note = await request("/git/blobs", "POST", { content: draft.text, encoding: "utf-8" });
  tree.push({ path: draft.source, mode: "100644", type: "blob", sha: note.sha });
  const result = await request("/git/trees", "POST", { base_tree: commit.tree.sha, tree });
  if (result.sha === commit.tree.sha) return { sha: note.sha, commit: head };
  const next = await request("/git/commits", "POST", { message: "更新课程笔记 " + draft.source.split("/").pop(), tree: result.sha, parents: [head] });
  await request("/git/refs/heads/" + BRANCH, "PATCH", { sha: next.sha, force: false });
  return { sha: note.sha, commit: next.sha };
}
