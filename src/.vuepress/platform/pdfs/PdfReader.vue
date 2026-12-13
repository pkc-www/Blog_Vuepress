<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { PDFViewer } from "@embedpdf/viewer-vue";

defineProps({ source: { type: String, required: true } });
const theme = ref("light");
const features = { "documents.open": false };
let themeObserver;

onMounted(() => {
  const root = document.documentElement;
  const syncTheme = () => { theme.value = root.dataset.theme === "dark" ? "dark" : "light"; };
  syncTheme();
  themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(root, { attributeFilter: ["data-theme"] });
});
onBeforeUnmount(() => themeObserver?.disconnect());
</script>

<template>
  <div class="pdf-reader">
    <PDFViewer class="pdf-viewer" :src="source" :theme="theme" locale="zh-CN" :features="features" :read-only="true" />
  </div>
</template>

<style scoped>
.pdf-reader {
  --epdf-accent: var(--vp-c-accent);
  --epdf-background: var(--vp-c-bg-alt);
  --epdf-canvas: var(--vp-c-bg-alt);
  --epdf-surface: var(--vp-c-bg);
  --epdf-surface-raised: var(--vp-c-bg-elv);
  --epdf-text: var(--vp-c-text);
  --epdf-text-muted: var(--vp-c-text-mute);
  --epdf-border: var(--vp-c-border);
  --epdf-hover: var(--vp-c-control-hover);
  --epdf-font: var(--font-ui, sans-serif);
  --epdf-radius: 8px;
  overflow: clip;
  height: calc(100dvh - var(--navbar-height, 3.75rem) - 1.5rem);
  min-height: 36rem;
  background: var(--bg-2);
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  box-shadow: 0 12px 36px rgb(0 0 0 / 8%);
}
.pdf-viewer { display: block; width: 100%; height: 100%; }
@media (max-width: 645px) {
  .pdf-reader {
    height: calc(100dvh - var(--navbar-height, 3.5rem) - 1rem);
    min-height: 28rem;
  }
}
</style>
