<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { withBase } from "vuepress/client";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { ROOT, REPO, BRANCH, encodePath, makeDraft, newSource, prepareImage, referencedAssets, validSource } from "./document.mjs";
import { getDraft, listDrafts, saveDraft } from "./storage.mjs";
import { publishDraft, remoteVersion, verifyEditorOwner } from "./github.mjs";
import Manuscript from "./Manuscript.vue";

const props = defineProps({ chapters: { type: Array, required: true } });
const route = useRoute();
const courses = computed(() => [...new Set(props.chapters.map(c => c.source?.split("/")[2]).filter(Boolean))]);
const localNames = ref([]);
const names = computed(() => [...new Set([...props.chapters.map(c => c.source), ...localNames.value])].filter(source => validSource(source, courses.value)));
const labels = computed(() => new Map(props.chapters.map(c => [c.source, c.title])));
const course = ref("");
const title = ref("");
const active = shallowRef(null);
const message = ref("");
const status = ref("");
const busy = ref(false);
const ready = ref(false);
const networkError = ref(false);
const tokenInput = ref("");
// 静态页加载完成后再允许输入，避免用户已填写的内容在 Vue 接管时丢失。
const interactive = ref(false);
let editorToken = "";
const compare = shallowRef(undefined);
const lastCommit = ref("");
const urls = shallowRef(new Map());
const publicDialog = ref(false);
let dirty = false;
const saveFailed = ref(false);
let saving = null;
let timer;
let mounted = true;

function rebuildImages() {
  for (const value of urls.value.values()) URL.revokeObjectURL(value);
  urls.value = new Map((active.value?.assets ?? []).map(a => [a.relative, URL.createObjectURL(a.blob)]));
}
function resolveImage(value) {
  let decoded;
  try { decoded = decodeURIComponent(value); } catch { return ""; }
  if (urls.value.has(decoded)) return urls.value.get(decoded);
  if (!active.value || !/^\.\/(?:图片|images)\/[\p{L}\p{N}_.() -]+\.(?:png|jpe?g|gif|webp|svg)$/iu.test(decoded)) return "";
  const dir = active.value.source.slice(0, active.value.source.lastIndexOf("/") + 1);
  return "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/" + encodePath(dir + decoded.slice(2));
}
function setActive(draft) {
  active.value = draft;
  dirty = false;
  saveFailed.value = false;
  status.value = "";
  compare.value = undefined;
  lastCommit.value = "";
  publicDialog.value = false;
  rebuildImages();
}
async function flush() {
  clearTimeout(timer);
  if (saving) return saving;
  saving = (async () => {
    while (dirty && active.value) {
      dirty = false;
      const copy = active.value;
      try {
        const revision = await saveDraft(copy);
        active.value = { ...active.value, revision };
        if (!localNames.value.includes(copy.source)) localNames.value.push(copy.source);
        status.value = "草稿已保存在此浏览器";
        saveFailed.value = false;
      } catch (error) {
        dirty = true;
        saveFailed.value = true;
        status.value = "本地未保存，请导出备份。" + (error?.message ?? "");
        return false;
      }
    }
    return true;
  })();
  try { return await saving; }
  finally { saving = null; }
}
function change(patch) {
  active.value = { ...active.value, ...patch };
  dirty = true;
  status.value = "正在保存草稿…";
  clearTimeout(timer);
  timer = setTimeout(flush, 300);
}
function unload(event) {
  if (!dirty && !saving && !saveFailed.value) return;
  void flush();
  event.preventDefault();
  event.returnValue = "";
}
async function run(action) {
  if (busy.value) return;
  busy.value = true;
  message.value = "";
  networkError.value = false;
  try { await action(); }
  catch (error) {
    networkError.value = true;
    message.value = error?.message || "操作失败，请检查网络后重试。";
  } finally { busy.value = false; }
}
async function open(source) {
  if (!validSource(source, courses.value)) return;
  await run(async () => {
    if (!await flush()) return;
    let draft;
    let localError = false;
    try { draft = await getDraft(source); } catch { localError = true; }
    if (localError && localNames.value.includes(source)) throw Error("无法读取现有本地草稿，请稍后重试。");
    if (draft) {
      setActive(draft);
      status.value = "已恢复此浏览器的草稿";
      return;
    }
    const response = await fetch(withBase("/knowledge/sources/" + encodePath(source.slice(ROOT.length))), { credentials: "omit" });
    if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw Error("无法读取本站文章快照。请检查连接或选择已有本地草稿。");
    const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await response.arrayBuffer());
    setActive(makeDraft(source, raw, raw));
    status.value = localError ? "浏览器存储不可用，修改后请导出。" : "已载入本站公开快照";
  });
}
async function create() {
  await run(async () => {
    if (!await flush()) return;
    const source = newSource(course.value, title.value, courses.value);
    if (names.value.includes(source) || await getDraft(source)) throw Error("同名文章或草稿已存在，请从列表打开。");
    const raw = "---\ntitle: " + JSON.stringify(title.value.trim()) + "\ncategory:\n  - " + JSON.stringify(course.value) + "\n---\n\n";
    setActive(makeDraft(source, raw, null));
    title.value = "";
    change({ text: raw });
    await flush();
  });
}
async function addImage(file, insert) {
  const source = active.value?.source;
  try {
    const asset = await prepareImage(file);
    if (!mounted || busy.value || active.value?.source !== source) return;
    if (!active.value.assets.some(a => a.relative === asset.relative)) {
      change({ assets: [...active.value.assets, asset] });
      urls.value = new Map(urls.value).set(asset.relative, URL.createObjectURL(asset.blob));
    }
    insert(asset.relative);
  } catch (error) { message.value = error.message; networkError.value = true; }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function recoverLocal() {
  if (!confirm("放弃当前未保存的修改并重新读取本地草稿？需要保留的内容请先导出。")) return;
  const source = active.value.source;
  await run(async () => {
    const draft = await getDraft(source);
    if (!draft) throw Error("此浏览器还没有可恢复版本，请先导出当前内容。");
    setActive(draft);
    status.value = "已恢复本地保存版本";
  });
}
async function exportDraft() {
  await run(async () => {
    const draft = active.value;
    const name = draft.source.split("/").pop();
    const assets = referencedAssets(draft);
    if (!assets.length) return download(new Blob([draft.text], { type: "text/markdown;charset=utf-8" }), name);
    const { zipSync, strToU8 } = await import("fflate");
    const files = { [name]: strToU8(draft.text) };
    for (const item of assets) files[item.relative.slice(2)] = new Uint8Array(await item.blob.arrayBuffer());
    download(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }), name.slice(0, -3) + ".zip");
  });
}
async function discard() {
  if (!confirm("删除此浏览器内这篇文章的草稿和粘贴附件？公开版本会保留。")) return;
  await run(async () => {
    clearTimeout(timer);
    if (saving) await saving;
    await saveDraft(active.value, true);
    localNames.value = localNames.value.filter(s => s !== active.value.source);
    setActive(null);
    message.value = "已删除本地草稿。";
  });
}
async function loadComparison() {
  await run(async () => {
    compare.value = await remoteVersion(active.value.source, courses.value, editorToken);
    message.value = compare.value ? "已读取 GitHub 版本，可在编辑区合并差异。" : "GitHub 当前没有这篇文章。";
  });
}
function acceptComparison(replace) {
  if (!compare.value || !confirm(replace ? "用所显示的 GitHub 正文替换当前草稿？" : "已逐项核对最新正文，并将当前草稿作为合并结果？")) return;
  const remote = compare.value;
  change({ baseSha: remote.sha, baseText: remote.text, ...(replace && { text: remote.text }) });
  compare.value = undefined;
  message.value = "已更新草稿的同步基线。";
}
async function publish() {
  await run(async () => {
    if (!active.value?.text.trim()) throw Error("文章为空。");
    if (!await flush()) return;
    const result = await publishDraft(active.value, courses.value, editorToken);
    lastCommit.value = result.commit;
    change({ baseText: active.value.text, baseSha: result.sha });
    publicDialog.value = false;
    await flush();
    message.value = "公开仓库已同步，页面将在部署完成后更新。";
  });
}
async function unlock() {
  await run(async () => {
    const candidate = tokenInput.value.trim();
    await verifyEditorOwner(candidate);
    if (!mounted) return;
    editorToken = candidate;
    tokenInput.value = "";
    course.value = courses.value[0] ?? "";
    try { localNames.value = await listDrafts(); }
    catch { status.value = "浏览器存储不可用，请及时导出笔记。"; }
    ready.value = true;
  });
  if (!mounted || !ready.value) return;
  const match = props.chapters.find(c => c.path === route.query.chapter || decodeURI(c.path) === route.query.chapter);
  if (match) await open(match.source);
}
async function lock() {
  await run(async () => {
    if (!await flush()) return;
    setActive(null);
    editorToken = "";
    title.value = "";
    localNames.value = [];
    ready.value = false;
  });
}
onMounted(() => {
  interactive.value = true;
  window.addEventListener("beforeunload", unload);
});
onBeforeRouteLeave(async () => busy.value ? false : await flush() || confirm("草稿保存失败。已导出备份并离开此页？"));
onBeforeUnmount(() => {
  mounted = false;
  window.removeEventListener("beforeunload", unload);
  clearTimeout(timer);
  editorToken = "";
  tokenInput.value = "";
  for (const url of urls.value.values()) URL.revokeObjectURL(url);
});
</script>
<template>
  <section class="note-editor" aria-label="笔记编辑器">
    <p v-if="message" :role="networkError ? 'alert' : 'status'">{{ message }}
      <a v-if="lastCommit" :href="'https://github.com/' + REPO + '/commit/' + lastCommit" target="_blank" rel="noopener noreferrer">查看提交</a>
    </p>
    <form v-if="!ready" class="publish" @submit.prevent="unlock">
      <p>笔记编辑仅供 pkc-www 使用。填写 Blog_Vuepress 仓库的 GitHub 个人访问令牌，权限为 Contents 读写。令牌只在本次打开的编辑器中使用。</p>
      <label>GitHub 个人访问令牌<input v-model="tokenInput" type="password" autocomplete="off" spellcheck="false" :disabled="!interactive || busy" required></label>
      <button :disabled="busy || !tokenInput.trim()">验证并打开编辑器</button>
    </form>
    <template v-else>
      <div class="commands"><button type="button" :disabled="busy" @click="lock">锁定编辑器</button></div>
      <label class="wide">文章与本地草稿
        <select :value="active?.source ?? ''" :disabled="busy" @change="open($event.target.value); $event.target.value = active?.source ?? ''">
          <option value="" disabled>选择一篇笔记</option>
          <optgroup v-for="dir in courses" :key="dir" :label="dir">
            <option v-for="src in names.filter(s => s.split('/')[2] === dir)" :key="src" :value="src">
              {{ labels.get(src) || src.split('/').pop().slice(0, -3) }}{{ localNames.includes(src) ? ' · 草稿' : '' }}
            </option>
          </optgroup>
        </select>
      </label>
      <details><summary>新建笔记</summary>
        <form @submit.prevent="create"><label>课程<select v-model="course"><option v-for="dir in courses" :key="dir">{{ dir }}</option></select></label>
          <label>文章名<input v-model="title" required maxlength="90" placeholder="例如 傅里叶级数习题"></label>
          <button :disabled="busy || !title.trim()">创建草稿</button>
        </form>
      </details>
      <p v-if="status" role="status">{{ status }}</p>
      <template v-if="active">
        <h3>{{ active.source.slice(ROOT.length) }}</h3>
        <Manuscript :key="active.source" :text="active.text" :image="resolveImage" :locked="busy" @edit="change({ text: $event })" @image="addImage" />
        <div class="commands">
          <button type="button" :disabled="busy" @click="exportDraft">导出{{ referencedAssets(active).length ? ' Markdown 与附件' : ' Markdown' }}</button>
          <button v-if="saveFailed" type="button" :disabled="busy" @click="recoverLocal">重新读取本地草稿</button>
          <button type="button" :disabled="busy" @click="loadComparison">对照 GitHub 最新版</button>
          <button type="button" :disabled="busy" @click="publicDialog = !publicDialog">公开同步…</button>
          <button v-if="localNames.includes(active.source)" type="button" :disabled="busy" @click="discard">删除本地草稿</button>
        </div>
        <section v-if="compare" class="compare">
          <h4>GitHub 最新正文</h4>
          <textarea aria-label="GitHub 最新正文，只读" readonly :value="compare.text" rows="8" />
          <div class="commands"><button :disabled="busy" @click="acceptComparison(true)">载入此版本</button>
          <button :disabled="busy" @click="acceptComparison(false)">保留手工合并结果</button></div>
        </section>
        <form v-if="publicDialog" class="publish" @submit.prevent="publish">
          <p>将本文和引用的粘贴图片一起提交至公开仓库 {{ REPO }} 的 {{ BRANCH }} 分支。</p>
          <button :disabled="busy">确认公开提交</button>
        </form>
      </template>
    </template>
  </section>
</template>
<style scoped>
.note-editor { margin-block:1rem 3rem; }
.note-editor :is(select,input,textarea,button), .note-editor :deep(textarea), .note-editor :deep(button) { color:var(--vp-c-text); background:var(--vp-c-bg); border:1px solid var(--vp-c-border); border-radius:.35rem; }
select,input,button,.note-editor :deep(button) { font:inherit; padding:.4rem .65rem; max-width:100%; box-sizing:border-box; }
button,summary,.note-editor :deep(button) { cursor:pointer; }
button:disabled { opacity:.65; }
:where(form,.commands) { display:flex; align-items:end; gap:.6rem; flex-wrap:wrap; margin:.75rem 0; }
label { display:grid; gap:.25rem; }
.wide select,.compare textarea { width:100%; }
.compare textarea { box-sizing:border-box; padding:.7rem; }
details { margin:.8rem 0; }
h3,p { overflow-wrap:anywhere; }
.publish { padding:1rem; border:1px solid var(--vp-c-border); }
.publish p { width:100%; margin:0; }
@media(max-width:600px) { label,.commands button { max-width:100%; } select { min-width:0; } }
</style>
