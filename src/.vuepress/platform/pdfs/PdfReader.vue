<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { PDFViewer } from "@embedpdf/viewer-vue";

const props = defineProps({
  source: { type: String, required: true },
  title: { type: String, default: "" },
  course: { type: String, default: "" },
  expanded: { type: Boolean, default: false },
});
const emit = defineEmits(["update:expanded", "close"]);

const theme = ref("light");
const closeBtn = ref(null);
const features = { "documents.open": false };
let themeObserver;

const exitExpanded = () => {
  if (!props.expanded) return;
  emit("update:expanded", false);
  emit("close");
};

const onKeyDown = (event) => {
  if (event.key === "Escape" && props.expanded) {
    event.preventDefault();
    exitExpanded();
  }
};

watch(
  () => props.expanded,
  (on) => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("pdf-fs-lock", on);
    if (on) void nextTick(() => closeBtn.value?.focus({ preventScroll: true }));
  },
  { immediate: true },
);

onMounted(() => {
  const root = document.documentElement;
  const syncTheme = () => { theme.value = root.dataset.theme === "dark" ? "dark" : "light"; };
  syncTheme();
  themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(root, { attributeFilter: ["data-theme"] });
  window.addEventListener("keydown", onKeyDown);
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  window.removeEventListener("keydown", onKeyDown);
  if (typeof document !== "undefined") {
    document.documentElement.classList.remove("pdf-fs-lock");
  }
});
</script>

<template>
  <div
    class="pdf-reader"
    :class="{ 'is-expanded': expanded }"
    :role="expanded ? 'dialog' : undefined"
    :aria-modal="expanded ? 'true' : undefined"
    :aria-label="expanded ? `${title || 'PDF'} 全屏阅读` : undefined"
  >
    <div v-if="expanded" class="pdf-fs-bar">
      <div class="pdf-fs-title">
        <span v-if="course" class="pdf-fs-course">{{ course }}</span>
        <span v-if="course && title" class="pdf-fs-sep" aria-hidden="true">·</span>
        <strong v-if="title">{{ title }}</strong>
      </div>
      <button
        ref="closeBtn"
        type="button"
        class="pdf-fs-close"
        aria-label="退出全屏阅读"
        @click="exitExpanded"
      >
        <span class="pdf-fs-esc" aria-hidden="true">ESC</span>
        <span>退出全屏</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5" />
        </svg>
      </button>
    </div>
    <PDFViewer class="pdf-viewer" :src="source" :theme="theme" locale="zh-CN" :features="features" :read-only="true" />
  </div>
</template>

<style>
html.pdf-fs-lock {
  overflow: hidden;
}
</style>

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
  display: flex;
  flex-direction: column;
  overflow: clip;
  height: calc(100dvh - var(--navbar-height, 3.75rem) - 1.5rem);
  min-height: 36rem;
  background: var(--bg-2);
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  box-shadow: 0 12px 36px rgb(0 0 0 / 8%);
}

.pdf-reader.is-expanded {
  position: fixed;
  inset: 0;
  z-index: 260;
  width: 100vw;
  height: 100dvh;
  min-height: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  background: var(--bg-1);
}

.pdf-fs-bar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 6px clamp(12px, 2vw, 22px);
  border-bottom: 1px solid var(--rule);
  background: var(--bg-1);
  color: var(--ink-1);
  font: 400 13.5px/1.3 var(--font-ui);
}

.pdf-fs-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.pdf-fs-course,
.pdf-fs-sep {
  flex: none;
  color: var(--ink-3);
  font-size: 12.5px;
}

.pdf-fs-title strong {
  overflow: hidden;
  text-overflow: ellipsis;
  font: 600 14.5px/1.3 var(--font-display);
  color: var(--ink-1);
}

.pdf-fs-close {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: var(--bg-2);
  color: var(--ink-1);
  font: 500 12.5px/1 var(--font-ui);
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease, background-color 160ms ease;
}

.pdf-fs-close svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.65;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.pdf-fs-close:hover,
.pdf-fs-close:focus-visible {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--bg-elevated);
}

.pdf-fs-close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.pdf-fs-esc {
  padding: 2px 5px;
  border: 1px solid var(--rule);
  border-radius: 4px;
  color: var(--ink-3);
  font: 500 10.5px/1 var(--font-mono);
  letter-spacing: 0.04em;
}

.pdf-viewer {
  display: block;
  width: 100%;
  flex: 1;
  min-height: 0;
}

@media (max-width: 645px) {
  .pdf-reader:not(.is-expanded) {
    height: calc(100dvh - var(--navbar-height, 3.5rem) - 1rem);
    min-height: 28rem;
  }
  .pdf-fs-esc,
  .pdf-fs-course,
  .pdf-fs-sep {
    display: none;
  }
}
</style>
