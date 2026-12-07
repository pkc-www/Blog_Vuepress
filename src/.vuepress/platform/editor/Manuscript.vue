<script setup>
import { nextTick, ref, watch } from "vue";
import { blocksOf } from "./preview.mjs";
import { restoreLineEndings } from "./document.mjs";
import BlockPreview from "./BlockPreview.vue";

const props = defineProps({
  text: { type: String, required: true },
  image: { type: Function, required: true },
  locked: Boolean,
});
const emit = defineEmits(["edit", "image"]);
const mode = ref("visual");
const active = ref(-1);
const parts = ref([]);
const editor = ref(null);
const area = () => editor.value?.querySelector("textarea");
let emitted;
function parse() {
  parts.value = blocksOf(props.text);
  if (!parts.value.length) parts.value = [""];
  active.value = -1;
}
watch(() => props.text, (value) => {
  if (value !== emitted) parse();
}, { immediate: true });

function changeMode(value) {
  mode.value = value;
  parse();
}
async function edit(i) {
  if (props.locked) return;
  active.value = i;
  await nextTick();
  area()?.focus();
}
function update(value) {
  if (props.locked) return;
  if (mode.value === "source") emitted = restoreLineEndings(props.text, value);
  else {
    parts.value[active.value] = restoreLineEndings(parts.value[active.value], value);
    emitted = parts.value.join("");
  }
  emit("edit", emitted);
}
function paste(event) {
  const image = Array.from(event.clipboardData?.items ?? []).find(item => item.type.startsWith("image/"));
  if (!image) return;
  event.preventDefault();
  const file = image.getAsFile();
  if (file) insertImage(file);
}
function insertImage(file) {
  const focused = area();
  const value = focused?.value ?? "";
  const start = focused?.selectionStart ?? 0;
  const end = focused?.selectionEnd ?? 0;
  const fallback = props.text;
  emit("image", file, (relative) => {
    const markup = "![](" + relative + ")";
    if (focused && area() === focused && focused.value === value) {
      update(value.slice(0, start) + markup + value.slice(end));
      nextTick(() => {
        focused.focus();
        focused.setSelectionRange(start + markup.length, start + markup.length);
      });
    } else {
      // File pickers and asynchronous decoding may move focus. Preserve intervening edits.
      const current = props.text ?? fallback;
      emitted = current + restoreLineEndings(current, "\n\n" + markup + "\n");
      emit("edit", emitted);
      parts.value = blocksOf(emitted);
      active.value = -1;
    }
  });
}
function choose(event) {
  const file = event.target.files?.[0];
  if (file) insertImage(file);
  event.target.value = "";
}
</script>
<template>
  <div ref="editor">
    <div class="modes" aria-label="编辑模式">
      <button type="button" :aria-pressed="mode === 'visual'" @click="changeMode('visual')">段落编辑</button>
      <button type="button" :aria-pressed="mode === 'source'" @click="changeMode('source')">全文源码</button>
      <label>插入图片<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" :disabled="locked" @change="choose"></label>
    </div>
    <textarea v-if="mode === 'source'" class="full-source" aria-label="Markdown 全文源码" :value="text" :disabled="locked" @input="update($event.target.value)" @paste="paste" />
    <div v-else class="paper">
      <small>点击段落修改，完成后查看排版。编辑时可粘贴图片。</small>
      <div v-for="(raw, i) in parts" :key="i" class="para">
        <template v-if="active === i">
          <textarea :aria-label="'第 ' + (i + 1) + ' 段源码'" :rows="Math.min(25, Math.max(3, raw.split('\n').length))" :value="raw" :disabled="locked" @input="update($event.target.value)" @paste="paste" @keydown.esc="parse" />
          <button type="button" @click="parse">完成此段</button>
        </template>
        <div v-else tabindex="0" role="button" :aria-label="'编辑第 ' + (i + 1) + ' 段'" @click="edit(i)" @keydown.enter.prevent="edit(i)" @keydown.space.prevent="edit(i)">
          <BlockPreview :raw="raw" :image="image" />
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.modes { display:flex; align-items:center; gap:.6rem; flex-wrap:wrap; margin:1rem 0; }
.modes label { display:inline-flex; align-items:center; gap:.4rem; flex-wrap:wrap; }
.modes input { max-width:14rem; }
.modes [aria-pressed="true"] { border-color:var(--vp-c-accent); font-weight:700; }
textarea { display:block; box-sizing:border-box; width:100%; padding:.8rem; font: .92rem/1.6 var(--vp-font-mono, monospace); }
.full-source { min-height:52vh; }
.paper { border-block:1px solid var(--vp-c-border); padding:1rem 0; }
.para { margin:.2rem 0; overflow-wrap:anywhere; }
.para [role="button"] { padding:.18rem .4rem; cursor:text; border-inline-start:2px solid transparent; overflow-x:auto; }
.para [role="button"]:is(:focus-visible,:hover) { border-color:var(--vp-c-accent); }
.para :deep(img) { max-width:100%; max-height:20rem; }
.para :deep(pre) { white-space:pre-wrap; }
.para :deep(.katex-display) { overflow-x:auto; overflow-y:hidden; }
.para :deep(.note-link) { color:var(--vp-c-accent); }
</style>
