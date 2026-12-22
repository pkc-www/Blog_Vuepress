<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from "vue";
import { onContentUpdated, useRoute } from "vuepress/client";

interface Heading {
  level: number;
  title: string;
  slug: string;
}

const route = useRoute();
const mounted = ref(false);
const isPost = computed(() =>
  mounted.value && route.path.startsWith("/post/") && route.path !== "/post/",
);
const sidebarPreference = ref<string | null>(null);
const compact = ref(false);
const sidebarOff = computed(() =>
  sidebarPreference.value === null ? compact.value : sidebarPreference.value === "off",
);
const wide = ref(false);
const tocOpen = ref(false);
const card = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const tocHasMore = ref(false);
const tocButton = ref<HTMLButtonElement>();
const headings = ref<Heading[]>([]);
const current = ref("");
const notice = ref("");
const fallback = ref<HTMLDialogElement>();
const source = ref("");

// 独立公式悬浮复制按钮（挂载在正文外的 .rd-ui 中，零 DOM 侵入，绝不影响划词批注定位）
const mathBtn = ref({ visible: false, top: 0, left: 0 });
const mathCopied = ref(false);
let activeMath: HTMLElement | null = null;
let hideMathTimer = 0;
let copiedTimer = 0;
let mathOverBtn = false;

function positionMathBtn() {
  if (!isPost.value || !activeMath || !document.contains(activeMath)) {
    mathBtn.value = { visible: false, top: 0, left: 0 };
    activeMath = null;
    return;
  }
  const rect = activeMath.getBoundingClientRect();
  if (rect.bottom < 72 || rect.top > window.innerHeight - 24 || rect.width < 20) {
    mathBtn.value = { visible: false, top: 0, left: 0 };
    return;
  }
  const btnWidth = mathCopied.value ? 78 : 34;
  const left = Math.min(window.innerWidth - btnWidth - 12, Math.max(12, rect.right - btnWidth - 6));
  const top = Math.max(66, rect.top + 4);
  mathBtn.value = { visible: true, top: Math.round(top), left: Math.round(left) };
}

function showMathFor(el: HTMLElement) {
  window.clearTimeout(hideMathTimer);
  if (activeMath !== el) {
    activeMath = el;
    mathCopied.value = false;
  }
  positionMathBtn();
}

function scheduleHideMath() {
  window.clearTimeout(hideMathTimer);
  hideMathTimer = window.setTimeout(() => {
    if (mathOverBtn) return;
    if (activeMath && document.activeElement === activeMath) return;
    activeMath = null;
    mathBtn.value = { visible: false, top: 0, left: 0 };
  }, 150);
}

function enterMathBtn() {
  mathOverBtn = true;
  window.clearTimeout(hideMathTimer);
}

function leaveMathBtn() {
  mathOverBtn = false;
  scheduleHideMath();
}

function onMathPointerOver(event: PointerEvent) {
  if (!isPost.value || event.pointerType === "touch" || !(event.target instanceof Element)) return;
  const block = event.target.closest<HTMLElement>("[vp-content] .katex-display");
  if (block) showMathFor(block);
}

function onMathPointerOut(event: PointerEvent) {
  if (!isPost.value || !activeMath || !(event.target instanceof Element)) return;
  const related = event.relatedTarget as Element | null;
  if (related && (activeMath.contains(related) || related.closest(".rd-math-copy"))) return;
  if (event.target.closest("[vp-content] .katex-display") === activeMath) scheduleHideMath();
}

function onMathFocusIn(event: FocusEvent) {
  if (!isPost.value || !(event.target instanceof Element)) return;
  const block = event.target.closest<HTMLElement>("[vp-content] .katex-display");
  if (block) showMathFor(block);
}

function onMathFocusOut(event: FocusEvent) {
  if (!isPost.value || !activeMath || !(event.target instanceof Element)) return;
  const related = event.relatedTarget as Element | null;
  if (related && (activeMath.contains(related) || related.closest(".rd-math-copy"))) return;
  if (event.target.closest("[vp-content] .katex-display") === activeMath) scheduleHideMath();
}

watchEffect(() => {
  if (!mounted.value) return;
  const root = document.documentElement.classList;
  root.toggle("rd-page", isPost.value);
  root.toggle("rd-nosb", isPost.value && sidebarOff.value);
});

const notifyNotes = () => window.dispatchEvent(new Event("rd-toc-resize"));

function toggleSidebar() {
  sidebarPreference.value = sidebarOff.value ? "on" : "off";
  try {
    localStorage.setItem("read:sidebar", sidebarPreference.value);
  } catch {
    // 禁用本地存储时只在本次生效。
  }
  void nextTick(notifyNotes);
  onScroll();
}

function closeOverlay(event: Event) {
  if (!tocOpen.value || wide.value) return;
  if (event instanceof KeyboardEvent) {
    if (event.key !== "Escape") return;
    tocButton.value?.focus();
  } else if (card.value?.contains(event.target as Node)) return;
  tocOpen.value = false;
}

// 只处理副本。KaTeX 的 MathML（含源码）和可见层都含文字，目录只取后者。
function headingText(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".katex-mathml").forEach(node => node.remove());
  // Hope 会用链接包裹整个标题，其他锚点插件也可能单独插入一个 #。
  copy.querySelectorAll(".header-anchor").forEach(anchor => {
    if (anchor.textContent?.trim() === "#") anchor.remove();
    else anchor.replaceWith(...anchor.childNodes);
  });
  return (copy.textContent ?? "").replace(/[\u200b\u2061]/g, "")
    .replace(/(\d)∘/g, "$1°").replace(/\s+/g, " ").trim();
}

function readContent() {
  if (!isPost.value) return;
  const content = document.querySelector("[vp-content]");
  if (!content) return;
  headings.value = [...content.querySelectorAll<HTMLElement>("h2[id], h3[id]")].map(el => ({
    level: Number(el.tagName[1]), title: headingText(el), slug: el.id,
  }));
  content.querySelectorAll<HTMLElement>(".katex").forEach(el => {
    el.title = "双击复制 LaTeX";
  });
  content.querySelectorAll<HTMLElement>(".katex-display").forEach(el => {
    el.tabIndex = 0;
    el.setAttribute("aria-label", "独立公式，按回车键复制 LaTeX");
  });
  spy();
}

// 主题把导航栏高度的留白放在标题内部，标题盒的顶部即为锚点位置。
function spy() {
  let slug = headings.value[0]?.slug ?? "";
  for (const h of headings.value) {
    const el = document.getElementById(h.slug);
    if (!el) continue;
    if (el.getBoundingClientRect().top > 64) break;
    slug = h.slug;
  }
  current.value = slug;
}

let frame = 0;
function onScroll() {
  if (!isPost.value || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    spy();
    if (activeMath) positionMathBtn();
  });
}

function go(heading: Heading) {
  const el = document.getElementById(heading.slug);
  if (!el) return;
  if (!wide.value) tocOpen.value = false;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "start" });
  history.replaceState(history.state, "", "#" + encodeURIComponent(heading.slug));
}

// 判断目录是否还可继续向下滚动，决定是否展示底部柔和渐隐提示
function syncTocFade() {
  const box = panel.value;
  if (!box || !tocOpen.value) {
    tocHasMore.value = false;
    return;
  }
  tocHasMore.value = box.scrollHeight > box.clientHeight + 2
    && box.scrollTop + box.clientHeight < box.scrollHeight - 4;
}

// 沿目录自身的滚动坐标移动细线，避免 scrollIntoView 同时带动正文。
function alignMarker() {
  const box = panel.value;
  if (!box || !tocOpen.value) {
    tocHasMore.value = false;
    return;
  }
  const active = box.querySelector<HTMLElement>(".active");
  if (!active) {
    box.style.setProperty("--marker-height", "0px");
    syncTocFade();
    return;
  }
  const top = active.offsetTop;
  const bottom = top + active.offsetHeight;
  box.style.setProperty("--marker-y", top + 4 + "px");
  box.style.setProperty("--marker-height", active.offsetHeight - 8 + "px");
  if (top < box.scrollTop) box.scrollTop = top;
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  syncTocFade();
}

let observer: ResizeObserver | undefined;
watch(card, (el, old) => {
  if (old) observer?.unobserve(old);
  if (el) observer?.observe(el);
});
watch([current, tocOpen, headings], alignMarker, { flush: "post" });

function resize() {
  compact.value = window.innerWidth < 960;
  const nextWide = window.innerWidth >= 1180;
  if (wide.value !== nextWide) wide.value = tocOpen.value = nextWide;
  alignMarker();
  onScroll();
}

// 标题本身是链接，点击其中的公式时避免首次点击触发跳转，打断双击。
function preventFormulaJump(event: MouseEvent) {
  if (isPost.value && event.target instanceof Element &&
    event.target.closest("[vp-content] .header-anchor .katex")) event.preventDefault();
}

let dismiss = 0;
async function writeLatex(tex: string, fromDisplay = false) {
  try {
    await navigator.clipboard.writeText(tex);
    notice.value = "已复制 LaTeX";
    window.clearTimeout(dismiss);
    dismiss = window.setTimeout(() => { notice.value = ""; }, 1700);
    if (fromDisplay) {
      mathCopied.value = true;
      positionMathBtn();
      window.clearTimeout(copiedTimer);
      copiedTimer = window.setTimeout(() => {
        mathCopied.value = false;
        if (activeMath) positionMathBtn();
      }, 1500);
    }
  } catch {
    // 非安全上下文或剪贴板权限被拒绝时仍能手动复制，在正文外展示源码。
    source.value = tex;
    await nextTick();
    fallback.value?.showModal();
    fallback.value?.querySelector("textarea")?.select();
  }
}

async function copyActiveMath() {
  const tex = activeMath?.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
  if (!tex) return;
  await writeLatex(tex, true);
}

async function copyFormula(event: MouseEvent | KeyboardEvent) {
  if (!isPost.value || !(event.target instanceof Element)) return;
  const target = event.target;
  const keyboard = event instanceof KeyboardEvent;
  if (keyboard && (event.key !== "Enter" || !target.matches(".katex-display"))) return;
  const math = target.closest<HTMLElement>("[vp-content] .katex, [vp-content] .katex-display");
  const tex = math?.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
  if (!tex) return;
  event.preventDefault();
  if (!keyboard) window.getSelection()?.removeAllRanges();
  const display = target.closest<HTMLElement>("[vp-content] .katex-display");
  if (display) activeMath = display;
  await writeLatex(tex, !!display);
}

onContentUpdated(reason => {
  if (reason !== "beforeUnmount") void nextTick(readContent);
});
watch(() => route.path, () => {
  headings.value = [];
  current.value = notice.value = "";
  activeMath = null;
  mathCopied.value = false;
  mathBtn.value = { visible: false, top: 0, left: 0 };
  tocOpen.value = wide.value;
  fallback.value?.close();
});

onMounted(() => {
  try {
    sidebarPreference.value = localStorage.getItem("read:sidebar");
  } catch {
    // 沿用默认布局。
  }
  observer = new ResizeObserver(() => {
    alignMarker();
    notifyNotes();
  });
  mounted.value = true;
  resize();
  void nextTick(readContent);
  window.addEventListener("resize", resize);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("pointerdown", closeOverlay);
  document.addEventListener("keydown", closeOverlay);
  document.addEventListener("click", preventFormulaJump);
  document.addEventListener("dblclick", copyFormula);
  document.addEventListener("keydown", copyFormula);
  document.addEventListener("pointerover", onMathPointerOver);
  document.addEventListener("pointerout", onMathPointerOut);
  document.addEventListener("focusin", onMathFocusIn);
  document.addEventListener("focusout", onMathFocusOut);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", resize);
  window.removeEventListener("scroll", onScroll);
  document.removeEventListener("pointerdown", closeOverlay);
  document.removeEventListener("keydown", closeOverlay);
  document.removeEventListener("click", preventFormulaJump);
  document.removeEventListener("dblclick", copyFormula);
  document.removeEventListener("keydown", copyFormula);
  document.removeEventListener("pointerover", onMathPointerOver);
  document.removeEventListener("pointerout", onMathPointerOut);
  document.removeEventListener("focusin", onMathFocusIn);
  document.removeEventListener("focusout", onMathFocusOut);
  window.clearTimeout(dismiss);
  window.clearTimeout(hideMathTimer);
  window.clearTimeout(copiedTimer);
  cancelAnimationFrame(frame);
  observer?.disconnect();
  document.documentElement.classList.remove("rd-page", "rd-nosb");
});
</script>

<template>
  <div v-if="isPost" class="rd-ui">
    <button
      type="button" class="rd-sb-toggle"
      :aria-expanded="!sidebarOff"
      :aria-label="sidebarOff ? '展开左侧目录栏' : '收起左侧目录栏'"
      :title="sidebarOff ? '展开左侧目录栏' : '收起左侧目录栏'"
      @click="toggleSidebar"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6">
        <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
        <path d="M9 4.5v15" />
        <path :d="sidebarOff ? 'M13 10l2 2-2 2' : 'M15 10l-2 2 2 2'" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <section v-if="headings.length" ref="card" class="rd-toc-card" :class="{ open: tocOpen }">
      <button
        ref="tocButton" type="button" class="rd-toc-head"
        :title="tocOpen ? '收起此页内容' : '展开此页内容'"
        :aria-expanded="tocOpen" aria-controls="rd-toc" aria-label="此页内容"
        @click="tocOpen = !tocOpen"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17">
          <path d="M3 6h18M3 12h10M3 18h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        <span>此页内容</span>
        <span class="rd-toc-count">{{ headings.length }}</span>
        <svg aria-hidden="true" class="rd-chev" viewBox="0 0 24 24" width="16" height="16">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <nav v-show="tocOpen" id="rd-toc" ref="panel" class="rd-toc" :class="{ 'has-more': tocHasMore }" aria-label="此页内容" @scroll.passive="syncTocFade">
        <a
          v-for="h in headings" :key="h.slug" :href="'#' + h.slug" :title="h.title"
          :class="['lv' + h.level, { active: h.slug === current }]"
          :aria-current="h.slug === current ? 'location' : undefined"
          @click.exact.prevent="go(h)"
        ><span>{{ h.title }}</span></a>
      </nav>
    </section>
    <button
      v-if="mathBtn.visible"
      type="button"
      class="rd-math-copy"
      :class="{ copied: mathCopied }"
      :style="{ top: mathBtn.top + 'px', left: mathBtn.left + 'px' }"
      :aria-label="mathCopied ? '已复制 LaTeX' : '复制 LaTeX 公式'"
      :title="mathCopied ? '已复制 LaTeX' : '复制 LaTeX 公式'"
      @pointerenter="enterMathBtn"
      @pointerleave="leaveMathBtn"
      @click="copyActiveMath"
    >
      <svg v-if="mathCopied" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M4 9.5 7.4 13 14.5 5.5" />
      </svg>
      <svg v-else viewBox="0 0 18 18" aria-hidden="true">
        <rect x="6" y="6" width="9" height="9" rx="1.6" />
        <path d="M12 6V4.6A1.6 1.6 0 0 0 10.4 3H4.6A1.6 1.6 0 0 0 3 4.6v5.8A1.6 1.6 0 0 0 4.6 12H6" />
      </svg>
      <span v-if="mathCopied">已复制</span>
    </button>
    <div class="rd-notice" role="status">{{ notice }}</div>
    <dialog ref="fallback" class="rd-source" aria-label="手动复制 LaTeX 源码">
      <label>请手动复制 LaTeX 源码<textarea readonly :value="source" rows="5" /></label>
      <button type="button" @click="fallback?.close()">关闭</button>
    </dialog>
  </div>
</template>

<style lang="scss">
@use "../annotate/reading";
</style>
