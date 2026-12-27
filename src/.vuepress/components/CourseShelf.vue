<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { RouteLink } from "vuepress/client";
import courses from "@temp/post-index.js";
import pdfs from "@temp/pdf-library.js";
import { pdfLibraryLink, pdfsForCourse } from "../platform/pdfs/library.mjs";
import { getCourseEdition } from "./course-editions.mjs";
import CourseSheet from "./CourseSheet.vue";
import ActionMark from "./ActionMark.vue";
import { useSheetPreview } from "./useSheetPreview.js";

const volumes = courses.map((course, idx) => ({
  ...course,
  number: String(idx + 1).padStart(2, "0"),
  edition: getCourseEdition(course.title),
  pdfs: pdfsForCourse(pdfs, course.path),
}));

const totals = volumes.reduce((sum, volume) => ({
  chapters: sum.chapters + volume.chapters.length,
  words: sum.words + volume.words,
}), { chapters: 0, words: 0 });

const numbered = (value: string | number) => String(value).padStart(2, "0");
const chapterMark = (chapters: Array<{ no?: string | null }>, chapter: { no?: string | null }, idx: number) => {
  if (chapter.no != null) return numbered(chapter.no);
  return chapters.some((item) => item.no != null) ? "导读" : numbered(idx + 1);
};
const words = (count: number) => (count >= 10000 ? `${(count / 10000).toFixed(1)} 万字` : `${count} 字`);

const selected = ref(Math.max(0, volumes.findIndex((item) => item.title === "信号与系统")));
const hovered = ref<number | null>(null);
const volume = computed(() => volumes[selected.value]);

const picks = computed(() => {
  const chapters = volume.value.chapters;
  if (chapters.length <= 4) return chapters;
  if (volume.value.title === "信号与系统" && chapters.length >= 10) {
    return [chapters[0], chapters[1], chapters[5], chapters[9]];
  }
  const chosen = [...new Set([chapters[0], ...chapters.filter((c) => c.desc.includes("实验")), ...chapters])].slice(0, 4);
  return chapters.filter((ch) => chosen.includes(ch));
});

const stageStyle = computed(() => ({
  "--stage-light": volume.value.edition.stageLight,
  "--stage-dark": volume.value.edition.stageDark,
  "--stage-gold": volume.value.edition.stageGold,
  "--stage-cloth": volume.value.edition.lightFoil
    ? `color-mix(in srgb, ${volume.value.edition.cloth} 57%, #231b0c)`
    : volume.value.edition.cloth,
}));

// 纯 GPU 2D A4 讲义队列定位：左侧顺次叠露 72px 索引边，选中 A4 单页独立凸出并留出呼吸间隙
const W_REST = 203.4; // 226px * 0.90
const W_ACT = 253.1;  // 226px * 1.12
const STEP = 72;
const GAP_LEFT = 16;
const GAP_RIGHT = 24;

function slotTx(index: number): number {
  const sel = selected.value;
  const lastIdx = volumes.length - 1;
  const leftAct = sel * STEP + (sel > 0 ? GAP_LEFT : 0);
  const rightAct = leftAct + W_ACT;
  const totalW = sel === lastIdx
    ? rightAct
    : rightAct + GAP_RIGHT + (lastIdx - sel - 1) * STEP + W_REST;

  let left: number;
  if (index < sel) {
    left = index * STEP;
  } else if (index === sel) {
    left = leftAct;
  } else {
    left = rightAct + GAP_RIGHT + (index - sel - 1) * STEP;
  }
  const visualW = index === sel ? W_ACT : W_REST;
  return Math.round(left + visualW / 2 - totalW / 2);
}

// 滚动进入视口时，各门课程的 A4 讲义从右侧顺次丝滑流进成排，落定后切换为 0ms 即时交互响应
const stageRef = ref<HTMLElement>();
const entered = ref(false);
const settled = ref(false);
let stageObserver: IntersectionObserver | null = null;
let settleTimer: number | null = null;

function triggerEntrance(immediate = false) {
  if (entered.value && settled.value) return;
  entered.value = true;
  if (immediate) {
    settled.value = true;
    if (settleTimer) { window.clearTimeout(settleTimer); settleTimer = null; }
    return;
  }
  if (!settleTimer) {
    settleTimer = window.setTimeout(() => {
      settled.value = true;
      settleTimer = null;
    }, 1180);
  }
}

// 顶部顺滑滑移衬线标题带
const marqueeRef = ref<HTMLElement>();
const marqueeShift = ref(0);

function syncMarquee() {
  const strip = marqueeRef.value;
  if (!strip) return;
  const activeEl = strip.children[selected.value] as HTMLElement | undefined;
  if (!activeEl) return;
  const target = activeEl.offsetLeft + activeEl.offsetWidth / 2;
  marqueeShift.value = -target;
}

const shelf = ref<HTMLElement>();
const dockRef = ref<HTMLElement>();
let narrowQuery: MediaQueryList | null = null;
const { inspectDialog, inspecting, openSheetLightbox, closeSheetLightbox, dismissPreview } = useSheetPreview(stageRef);
const catalogueOpen = ref(false);
const catalogue = ref<HTMLElement>();
const catalogueTrigger = ref<HTMLButtonElement>();
const modeKey = "avalanche:course-view";
const directory = ref(false);

// 仅在横向选课条内部把当前课程平滑居中，不带动整页纵向滚动
function syncDock(instant = false) {
  const dock = dockRef.value;
  if (!dock || dock.offsetWidth === 0) return;
  const pill = dock.children[selected.value] as HTMLElement | undefined;
  if (!pill) return;
  const maxScroll = Math.max(0, dock.scrollWidth - dock.clientWidth);
  const left = Math.min(maxScroll, Math.max(0, pill.offsetLeft - (dock.clientWidth - pill.offsetWidth) / 2));
  const reduced = instant || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  dock.scrollTo({ left, behavior: reduced ? "instant" : "smooth" });
}

function onNarrowChange() {
  nextTick(() => {
    syncMarquee();
    syncDock(true);
  });
}

onMounted(() => {
  try { directory.value = localStorage.getItem(modeKey) === "directory"; } catch { /* 忽略隐私模式 */ }
  nextTick(() => {
    syncMarquee();
    syncDock(true);
  });
  document.addEventListener("pointerdown", dismissOutside);
  document.addEventListener("focusin", dismissOutside);
  window.addEventListener("resize", syncMarquee, { passive: true });
  narrowQuery = window.matchMedia?.("(max-width: 1120px)") ?? null;
  narrowQuery?.addEventListener?.("change", onNarrowChange);

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reduced || typeof IntersectionObserver === "undefined" || !stageRef.value) {
    triggerEntrance(true);
    return;
  }

  stageObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        triggerEntrance(false);
        stageObserver?.disconnect();
        stageObserver = null;
      }
    },
    { threshold: 0.14 },
  );
  stageObserver.observe(stageRef.value);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", dismissOutside);
  document.removeEventListener("focusin", dismissOutside);
  window.removeEventListener("resize", syncMarquee);
  narrowQuery?.removeEventListener?.("change", onNarrowChange);
  stageObserver?.disconnect();
  if (settleTimer) window.clearTimeout(settleTimer);
});

function dismissOutside(event: Event) {
  if (catalogueOpen.value && !catalogue.value?.contains(event.target as Node)) {
    catalogueOpen.value = false;
  }
}

function closeCatalogue() {
  catalogueOpen.value = false;
  catalogueTrigger.value?.focus({ preventScroll: true });
}

async function browseCatalogue(event: KeyboardEvent) {
  if (event.key === "Escape" && catalogueOpen.value) {
    closeCatalogue();
    return;
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  catalogueOpen.value = true;
  await nextTick();
  const options = Array.from(catalogue.value?.querySelectorAll<HTMLElement>(".sp-overlay button, .sp-overlay a") ?? []);
  if (!options.length) return;
  const current = options.indexOf(event.target as HTMLElement);
  const step = event.key === "ArrowDown" ? 1 : -1;
  const start = current < 0 && step < 0 ? 0 : current;
  options[(start + step + options.length) % options.length].focus();
}

function pickCourse(index: number) {
  if (directory.value) setView(false);
  selectOnly(index);
  closeCatalogue();
}

function changeView(event: KeyboardEvent) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const list = event.key === "ArrowRight";
  setView(list);
  (event.currentTarget as HTMLElement).querySelectorAll("button")[list ? 1 : 0].focus();
}

function choose(index: number, event: MouseEvent) {
  triggerEntrance(true);
  const next = (index + volumes.length) % volumes.length;
  if (next === selected.value) {
    openSheetLightbox(event);
    return;
  }
  selected.value = next;
  catalogueOpen.value = false;
  nextTick(() => {
    syncMarquee();
    syncDock();
  });
}

function selectOnly(index: number) {
  triggerEntrance(true);
  selected.value = (index + volumes.length) % volumes.length;
  catalogueOpen.value = false;
  nextTick(() => {
    syncMarquee();
    syncDock();
  });
}

function setView(list: boolean) {
  triggerEntrance(true);
  directory.value = list;
  catalogueOpen.value = false;
  try { localStorage.setItem(modeKey, list ? "directory" : "sheets"); } catch { /* 仅本次有效 */ }
  if (!list) {
    nextTick(() => {
      syncMarquee();
      syncDock(true);
    });
  }
}

function browse(event: KeyboardEvent) {
  let index = selected.value;
  if (event.key === "Home") index = 0;
  else if (event.key === "End") index = volumes.length - 1;
  else if (event.key === "ArrowRight" || event.key === "ArrowDown") index++;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") index--;
  else return;
  event.preventDefault();
  selectOnly(index);
  nextTick(() => {
    const container = dockRef.value?.offsetWidth ? dockRef.value : shelf.value;
    container?.querySelectorAll<HTMLElement>("[role='tab']")[selected.value]?.focus({ preventScroll: true });
  });
}

const sectionLinks = [
  { label: "全部笔记", sub: "课程目录与章节搜索", to: "/post/" },
  { label: "PDF 资料库", sub: "手写笔记与讲义", to: "/notes/pdfs.html" },
  { label: "知识助手", sub: "本地课程问答", to: "/notes/ask.html" },
  { label: "批注复习", sub: "划词高亮与回顾", to: "/review/" },
  { label: "笔记编辑", sub: "站内文稿编辑", to: "/notes/editor.html" },
];
</script>

<template>
  <section
    id="courses"
    ref="stageRef"
    class="sp-stage"
    :class="{ 'is-entered': entered, 'is-settled': settled, 'is-inspecting': inspecting }"
    :style="stageStyle"
    aria-labelledby="courses-heading"
  >
    <div class="sp-stage-inner">
      <!-- 课程快速索引与视图切换 -->
      <header class="sp-bar">
        <div class="sp-bar-left">
          <h2 id="courses-heading" class="sp-press-wordmark">
            <span class="sp-num">01</span>
            <span class="sp-slash">/</span>
            <span>课程笔记</span>
          </h2>
          <div ref="catalogue" class="sp-catalogue" @keydown="browseCatalogue">
            <button
              ref="catalogueTrigger"
              type="button"
              class="sp-catalogue-btn"
              :aria-expanded="catalogueOpen"
              :aria-controls="catalogueOpen ? 'sp-library-overlay' : undefined"
              @click="catalogueOpen = !catalogueOpen"
            >
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path d="M3 3v12M6.5 3v12M10 4l2.5-1 3 11-2.5 1z" />
              </svg>
              全部课程
              <svg class="sp-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
            </button>
            <div
              v-if="catalogueOpen"
              id="sp-library-overlay"
              class="sp-overlay"
              role="region"
              aria-label="全部课程快速索引"
            >
              <div class="sp-overlay-col">
                <div class="sp-overlay-head">全部课程 · {{ volumes.length }} 门</div>
                <ul>
                  <li v-for="(item, idx) in volumes" :key="item.path">
                    <button
                      type="button"
                      :aria-current="idx === selected ? 'true' : undefined"
                      @click="pickCourse(idx)"
                    >
                      <span class="sp-ov-dot" aria-hidden="true" :style="{ backgroundColor: item.edition.cloth }"></span>
                      <span class="sp-ov-no">{{ item.number }}</span>
                      <span class="sp-ov-title">{{ item.title }}</span>
                      <span class="sp-ov-en" lang="en">{{ item.edition.en }}</span>
                      <svg class="sp-ov-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7" /></svg>
                    </button>
                  </li>
                </ul>
              </div>
              <div class="sp-overlay-col sp-overlay-side">
                <div class="sp-overlay-head">站点页面</div>
                <ul>
                  <li v-for="sec in sectionLinks" :key="sec.to">
                    <RouteLink :to="sec.to" @click="catalogueOpen = false">
                      <span class="sp-sec-label">{{ sec.label }}</span>
                      <span class="sp-sec-sub">{{ sec.sub }}</span>
                    </RouteLink>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div class="sp-bar-right">
          <span class="sp-count">{{ volumes.length }} 门课程 · {{ totals.chapters }} 篇 · {{ words(totals.words) }}</span>
          <div class="shelf-switch" :class="{ 'is-directory': directory }" role="group" aria-label="课程视图" @keydown="changeView">
            <button type="button" :aria-pressed="!directory" @click="setView(false)">
              <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 2.5h8l3 3v10H3zM11 2.5v3h3M5.5 9h6M5.5 12h4.5" /></svg>
              讲义
            </button>
            <button type="button" :aria-pressed="directory" @click="setView(true)">
              <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M6 4h10M6 9h10M6 14h10M2 4h.5M2 9h.5M2 14h.5" /></svg>
              目录
            </button>
          </div>
        </div>
      </header>

      <!-- 紧凑目录模式 -->
      <ol v-if="directory" class="shelf-directory">
        <li
          v-for="(book, i) in volumes"
          :key="book.path"
          :style="{ '--item-cloth': book.edition.cloth }"
        >
          <RouteLink :to="book.path">
            <span class="dir-no">{{ numbered(i + 1) }}</span>
            <span class="dir-swatch" aria-hidden="true"></span>
            <span class="dir-main">
              <strong>{{ book.title }}</strong>
              <em lang="en">{{ book.edition.en }}</em>
            </span>
            <small>{{ book.chapters.length }} 篇 · {{ words(book.words) }}</small>
            <span class="dir-arrow" aria-hidden="true">↗</span>
          </RouteLink>
        </li>
      </ol>

      <!-- 纯 2D A4 讲义队列展台 -->
      <div v-else-if="volume" class="sp-showcase">
        <!-- 顶部顺滑滑移衬线标题带 -->
        <div class="sp-marquee-viewport" aria-live="polite">
          <div
            ref="marqueeRef"
            class="sp-marquee-strip"
            :style="{ transform: `translate3d(${marqueeShift}px, 0, 0)` }"
          >
            <button
              v-for="(book, idx) in volumes"
              :key="book.path"
              type="button"
              class="sp-marquee-item"
              :class="{ 'is-active': idx === selected }"
              @click="selectOnly(idx)"
            >
              <span class="sp-mq-title">{{ book.title }}</span>
              <span v-if="idx === selected" class="sp-mq-en" lang="en">{{ book.edition.en }}</span>
            </button>
          </div>
        </div>

        <!-- 窄屏/移动端单张精选 A4 讲义主展区 -->
        <div class="sp-mobile-hero-sheet">
          <button
            type="button"
            class="sp-open-trigger"
            aria-haspopup="dialog"
            :aria-label="`放大查看《${volume.title}》讲义首页`"
            @click="openSheetLightbox"
          >
            <CourseSheet
              :key="volume.path"
              :title="volume.title"
              size="spread"
              state="standalone"
            />
          </button>
        </div>

        <!-- 桌面端全常驻 2D A4 讲义队列（滚入顺序流进 + 悬停平滑上抽 + 选中独立凸出） -->
        <div
          ref="shelf"
          class="sp-desk-2d"
          role="tablist"
          :aria-label="`${volumes.length} 门课程 A4 讲义队列`"
          @keydown="browse"
        >
          <div
            v-for="(book, i) in volumes"
            :key="book.path"
            class="sp-slot-2d"
            :class="{
              'is-selected': selected === i,
              'is-hovered': hovered === i && selected !== i,
            }"
            :style="{
              '--tx': `${slotTx(i)}px`,
              '--idx': i,
              zIndex: selected === i ? 30 : i + 1,
            }"
            @pointerenter="hovered = i"
            @pointerleave="hovered === i && (hovered = null)"
          >
            <button
              :id="'sheet-' + i"
              type="button"
              class="sp-sheet-btn"
              role="tab"
              :aria-selected="selected === i"
              :tabindex="selected === i ? 0 : -1"
              :aria-label="selected === i ? `放大查看《${book.title}》讲义` : `选中《${book.title}》讲义`"
              aria-controls="sp-dossier-panel"
              :aria-haspopup="selected === i ? 'dialog' : undefined"
              @click="choose(i, $event)"
            >
              <CourseSheet
                :title="book.title"
                size="deck"
                :state="selected === i ? 'active' : 'resting'"
              />
            </button>
          </div>
        </div>

        <!-- 移动端横向选课条 -->
        <div ref="dockRef" class="sp-mobile-dock" role="tablist" aria-label="切换课程" @keydown="browse">
          <button
            v-for="(book, i) in volumes"
            :key="book.path"
            type="button"
            class="sp-dock-pill"
            :class="{ active: selected === i }"
            :style="{ '--pill-accent': book.edition.cloth }"
            role="tab"
            :aria-selected="selected === i"
            :tabindex="selected === i ? 0 : -1"
            @click="selectOnly(i)"
          >
            <i class="sp-pill-bar" aria-hidden="true"></i>
            <span>{{ book.number }}</span>
            <strong>{{ book.title }}</strong>
          </button>
        </div>

        <!-- 底部课程信息与快捷章节栏 -->
        <div id="sp-dossier-panel" class="sp-dossier" role="tabpanel" :aria-labelledby="'sheet-' + selected">
          <div class="sp-dossier-head">
            <div :key="volume.path" class="sp-dossier-id">
              <span class="sp-dossier-vol">{{ volume.number }} / {{ volumes.length }}</span>
              <h3><RouteLink :to="volume.path">{{ volume.title }}</RouteLink></h3>
              <span class="sp-dossier-meta">{{ volume.chapters.length }} 篇 · {{ words(volume.words) }}</span>
            </div>

            <div class="sp-dossier-actions">
              <button type="button" class="action-preview" aria-label="预览讲义" aria-haspopup="dialog" @click="openSheetLightbox">
                <ActionMark kind="expand" /><span class="preview-label">预览讲义</span>
              </button>
              <RouteLink
                v-for="pdf in volume.pdfs"
                :key="pdf.id"
                :to="pdfLibraryLink({ pdf: pdf.id })"
                class="action-text"
              >
                手写 PDF <ActionMark kind="external" />
              </RouteLink>
              <RouteLink :to="volume.path" class="action-primary">
                进入笔记 <ActionMark kind="forward" />
              </RouteLink>
            </div>
          </div>

          <div class="sp-dossier-body">
            <p class="sp-dossier-blurb">{{ volume.desc }}</p>
            <ol class="sp-dossier-chapters">
              <li v-for="(chapter, idx) in picks" :key="chapter.path">
                <RouteLink :to="chapter.path" :title="chapter.title">
                  <span class="sp-ch-no">{{ chapterMark(volume.chapters, chapter, idx) }}</span>
                  <span class="sp-ch-name">{{ chapter.name }}</span>
                  <span class="sp-ch-arr" aria-hidden="true">↗</span>
                </RouteLink>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>

    <!-- A4 讲义放大预览与直达浮层 -->
    <dialog
      ref="inspectDialog"
      class="sp-lightbox"
      :style="stageStyle"
      :aria-label="`《${volume.title}》讲义预览`"
      @click.self="closeSheetLightbox"
      @cancel.prevent="closeSheetLightbox"
    >
      <div class="sp-lb-shell">
        <div class="sp-lb-top">
          <span class="sp-lb-kicker">{{ volume.number }} / {{ volumes.length }} · {{ volume.title }}</span>
          <button type="button" class="sp-lb-close" aria-label="关闭预览" @click="closeSheetLightbox">
            <span class="esc-hint" aria-hidden="true">ESC</span><ActionMark kind="close" />
          </button>
        </div>

        <div class="sp-lb-grid">
          <div class="sp-lb-stage">
            <CourseSheet
              :key="'lb-' + volume.path"
              :title="volume.title"
              size="lightbox"
              state="standalone"
            />
          </div>

          <div class="sp-lb-info">
            <div class="sp-lb-vol">{{ volume.number }} / {{ volumes.length }}</div>
            <h3>{{ volume.title }}</h3>
            <p class="sp-lb-en" lang="en">{{ volume.edition.en }}</p>
            <p class="sp-lb-desc">{{ volume.desc }}</p>

            <div class="sp-lb-stats">
              <span>{{ volume.chapters.length }} 篇笔记</span>
              <span>{{ words(volume.words) }}</span>
            </div>

            <ol class="sp-lb-chapters">
              <li v-for="(chapter, idx) in picks" :key="chapter.path">
                <RouteLink :to="chapter.path" @click="dismissPreview">
                  <span>{{ chapterMark(volume.chapters, chapter, idx) }}</span>
                  <strong>{{ chapter.name }}</strong>
                  <em aria-hidden="true">↗</em>
                </RouteLink>
              </li>
            </ol>

            <div class="sp-lb-actions">
              <RouteLink :to="volume.path" class="action-primary" @click="dismissPreview">
                阅读笔记 <ActionMark kind="forward" />
              </RouteLink>
              <RouteLink
                v-for="pdf in volume.pdfs"
                :key="pdf.id"
                :to="pdfLibraryLink({ pdf: pdf.id })"
                class="action-text"
                @click="dismissPreview"
              >
                手写 PDF <ActionMark kind="external" />
              </RouteLink>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  </section>
</template>
