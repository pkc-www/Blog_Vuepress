<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouteLink, withBase } from "vuepress/client";
import courses from "@temp/post-index.js";
import pdfs from "@temp/pdf-library.js";
import { pdfLibraryLink, pdfsForCourse, pdfTypes } from "../platform/pdfs/library.mjs";
import { getCourseEdition } from "./course-editions.mjs";
import CourseSheet from "./CourseSheet.vue";
import ActionMark from "./ActionMark.vue";

interface Chapter {
  no: string | null;
  name: string;
  title: string;
  path: string;
  desc: string;
  date: string | null;
}

interface Course {
  title: string;
  path: string;
  desc: string;
  tag: string | null;
  hue: number;
  words: number;
  updated: string | null;
  chapters: Chapter[];
}

const subjects = {
  基础理论: ["复变函数", "电磁场", "热力学与传热学"],
  信号与控制: ["信号与系统", "自动控制原理"],
  电机与电力: ["电机学", "电力系统分析"],
  电子技术: ["数字电子技术基础", "模拟电子技术基础", "电力电子基础", "电力电子进阶"],
};
const filters = ["全部", ...Object.keys(subjects)];
const previewSize = 4;
const pad = (n: number) => String(n).padStart(2, "0");
const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s/g, "");

const list = (courses as Course[]).map((course, index) => {
  const subject = Object.entries(subjects).find(([, titles]) => titles.includes(course.title))?.[0];
  const numbered = course.chapters.some((chapter) => chapter.no);
  const edition = getCourseEdition(course.title);
  return {
    ...course,
    subject,
    edition,
    number: pad(index + 1),
    pdfs: pdfsForCourse(pdfs, course.path),
    terms: normalize([course.title, course.tag, subject, edition.en].join(" ")),
    chapters: course.chapters.map((chapter, i) => ({
      ...chapter,
      number: chapter.no?.padStart(2, "0") ?? (numbered ? "导读" : pad(i + 1)),
      terms: normalize([chapter.title, chapter.desc, decodeURI(chapter.path).split("/").pop()].join(" ")),
    })),
  };
});

const selected = ref("全部");
const query = ref("");
const viewKey = "avalanche:catalog-view";
const compact = ref(false);

const keywords = computed(() => query.value.trim().toLowerCase().normalize("NFKC").split(/\s+/).filter(Boolean));
const filtered = computed(() => {
  const results = [];
  for (const course of list) {
    if (selected.value !== "全部" && selected.value !== course.subject) continue;
    const terms = keywords.value.filter((term) => !course.terms.includes(term));
    const matching = course.chapters.filter((chapter) => terms.every((term) => chapter.terms.includes(term)));
    if (!matching.length && !terms.every((term) => normalize(course.desc).includes(term))) continue;
    results.push({
      ...course,
      preview: !keywords.value.length
        ? course.chapters.slice(0, previewSize)
        : matching.length ? matching : course.chapters,
    });
  }
  return results;
});

// 搜索时直接呈现紧凑结果，平时默认逐卷实景展陈
const showCinema = computed(() => !compact.value && !keywords.value.length && filtered.value.length > 0);
const activeSlide = ref(0);
const activeCourse = computed(() => filtered.value[activeSlide.value] ?? filtered.value[0]);
const slideEls = ref<HTMLElement[]>([]);
let scrollRaf = 0;

// 按视口垂直中线最近距离判定当前画幅：无论向下滑半程后反向回滑，还是快速双向拖动，状态与背景都严格可逆、绝不卡死
function syncActiveSlide() {
  scrollRaf = 0;
  if (!showCinema.value || !slideEls.value.length) return;
  const midY = window.innerHeight * 0.5;
  let bestIdx = activeSlide.value;
  let bestDist = Infinity;
  for (let i = 0; i < slideEls.value.length; i++) {
    const el = slideEls.value[i];
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const dist = Math.abs((rect.top + rect.bottom) * 0.5 - midY);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  if (bestIdx !== activeSlide.value) activeSlide.value = bestIdx;
}

function scheduleSync() {
  if (!showCinema.value || scrollRaf) return;
  scrollRaf = requestAnimationFrame(syncActiveSlide);
}

function setSlideRef(el: unknown, index: number) {
  if (el instanceof HTMLElement) slideEls.value[index] = el;
}

function jumpToSlide(index: number) {
  activeSlide.value = index;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  slideEls.value[index]?.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
}

// 筛选栏平滑底线指示（与顶栏导航保持一致）
const filtersRef = ref<HTMLElement>();
const filterHovered = ref(-1);
const filterFocused = ref(-1);
let filterResizeObs: ResizeObserver | null = null;
const filterTarget = computed(() => {
  if (filterHovered.value >= 0) return filterHovered.value;
  if (filterFocused.value >= 0) return filterFocused.value;
  return Math.max(0, filters.indexOf(selected.value));
});

function syncFilterMarker() {
  const el = filtersRef.value;
  if (!el) return;
  const btn = el.querySelectorAll("button")[filterTarget.value];
  if (!btn) return;
  el.style.setProperty("--f-x", `${btn.offsetLeft}px`);
  el.style.setProperty("--f-w", `${btn.offsetWidth}px`);
  el.classList.add("has-marker");
}

function onFilterFocus(event: FocusEvent, index: number) {
  if ((event.currentTarget as HTMLElement).matches(":focus-visible")) {
    filterHovered.value = -1;
    filterFocused.value = index;
  }
}

function changeCatalogView(event: KeyboardEvent) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const isIndex = event.key === "ArrowRight";
  setCompact(isIndex);
  (event.currentTarget as HTMLElement).querySelectorAll("button")[isIndex ? 1 : 0]?.focus();
}

onMounted(() => {
  try { compact.value = localStorage.getItem(viewKey) === "index"; } catch { /* 忽略隐私模式 */ }
  window.addEventListener("scroll", scheduleSync, { passive: true });
  window.addEventListener("resize", scheduleSync, { passive: true });
  filterResizeObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncFilterMarker) : null;
  if (filtersRef.value) filterResizeObs?.observe(filtersRef.value);
  nextTick(() => {
    syncActiveSlide();
    syncFilterMarker();
  });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", scheduleSync);
  window.removeEventListener("resize", scheduleSync);
  filterResizeObs?.disconnect();
  if (scrollRaf) cancelAnimationFrame(scrollRaf);
});

watch(filterTarget, () => nextTick(syncFilterMarker));

watch([showCinema, () => filtered.value.length], () => {
  activeSlide.value = 0;
  slideEls.value = [];
  nextTick(syncActiveSlide);
});

function setCompact(value: boolean) {
  compact.value = value;
  try { localStorage.setItem(viewKey, value ? "index" : "cinema"); } catch { /* 仅本次有效 */ }
}

const reset = () => {
  selected.value = "全部";
  query.value = "";
};

const recent = list
  .flatMap((course) =>
    course.chapters
      .filter((chapter) => chapter.date)
      .map((chapter) => ({
        ...chapter,
        date: chapter.date!,
        course: course.title,
        cloth: course.edition.cloth,
        hue: course.hue,
      })),
  )
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 5);

const stats = [
  { label: "课程", value: list.length, unit: "门" },
  { label: "笔记", value: list.reduce((sum, course) => sum + course.chapters.length, 0), unit: "篇" },
  { label: "总字数", value: (list.reduce((sum, course) => sum + course.words, 0) / 10000).toFixed(1), unit: "万字" },
  { label: "最近更新", value: recent[0]?.date.slice(5) ?? "—", datetime: recent[0]?.date },
];
</script>

<template>
  <div class="post-index">
    <!-- 顶部总览与开篇目录（去除冗余傅里叶小组件） -->
    <div class="pi-container">
      <header class="pi-hero">
        <div class="pi-hero-main">
          <h1 class="pi-title">博文大全</h1>
          <p class="pi-lead">清华大学电机系专业课程笔记、习题整理与手写 PDF 归档。向下滑动即可逐门浏览每门课的独立实景页，也可直接在下方目录跳转。</p>
        </div>

        <dl class="pi-stats">
          <div v-for="item in stats" :key="item.label" class="pi-stat">
            <dt>{{ item.label }}</dt>
            <dd>
              <time v-if="item.datetime" :datetime="item.datetime" :title="item.datetime">{{ item.value }}</time>
              <template v-else>{{ item.value }}<small v-if="item.unit">{{ item.unit }}</small></template>
            </dd>
          </div>
        </dl>
      </header>

      <div class="pi-toolbar">
        <div
          ref="filtersRef"
          class="pi-filters"
          role="group"
          aria-label="按学科筛选"
          @mouseleave="filterHovered = -1"
          @focusout="filterFocused = -1"
        >
          <button
            v-for="(filter, idx) in filters"
            :key="filter"
            type="button"
            :aria-pressed="selected === filter"
            @mouseenter="filterHovered = idx"
            @focus="onFilterFocus($event, idx)"
            @click="selected = filter"
          >{{ filter }}</button>
        </div>

        <div class="pi-controls">
          <label class="pi-search">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="6" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <input v-model="query" type="search" placeholder="搜索课程或章节" aria-label="搜索课程或章节" />
          </label>

          <div
            class="pi-view-switch"
            :class="{ 'is-index': compact }"
            role="group"
            aria-label="目录呈现方式"
            @keydown="changeCatalogView"
          >
            <button type="button" :aria-pressed="!compact" @click="setCompact(false)">展陈</button>
            <button type="button" :aria-pressed="compact" @click="setCompact(true)">索引</button>
          </div>
        </div>
      </div>

      <!-- 开篇快览目录：一眼看完所有课程，点击滑达对应独立实景页 -->
      <nav v-if="showCinema" class="pi-quick-dir" aria-label="课程快速跳转目录">
        <button
          v-for="(course, idx) in filtered"
          :key="course.path"
          type="button"
          class="pi-qd-item"
          :class="{ active: activeSlide === idx }"
          :style="{ '--item-cloth': course.edition.cloth }"
          @click="jumpToSlide(idx)"
        >
          <span class="pi-qd-no">{{ course.number }}</span>
          <i class="pi-qd-bar" aria-hidden="true"></i>
          <span class="pi-qd-title">{{ course.title }}</span>
          <small>{{ course.chapters.length }} 篇</small>
        </button>
      </nav>

      <p class="pi-status" role="status">找到 {{ filtered.length }} 门课程</p>
      <div v-if="!filtered.length" class="pi-empty">
        没有符合条件的课程或章节。
        <button type="button" @click="reset">清除筛选</button>
      </div>
    </div>

    <!-- ===========================================================
         逐卷实景滚动展陈（滚动自动平滑切换每门课的真实实物背景图）
         =========================================================== -->
    <section
      v-if="showCinema"
      class="pi-cinema"
      :style="{
        '--veil-light': activeCourse?.edition.stageLight ?? '#eceee9',
        '--veil-dark': activeCourse?.edition.stageDark ?? '#151714',
      }"
      aria-label="课程实景逐卷展示"
    >
      <!-- 共享吸顶实景背景舞台：同一时刻仅挂载当前与相邻共 ≤3 张轻量化图片，极低内存占用 -->
      <div class="pi-backdrop-sticky" aria-hidden="true">
        <template v-for="(course, idx) in filtered" :key="course.path">
          <div
            v-if="Math.abs(idx - activeSlide) <= 1"
            class="pi-backdrop-layer"
            :class="{ 'is-active': idx === activeSlide }"
          >
            <img
              class="sp-scene-photo"
              :src="withBase(course.edition.scene)"
              alt=""
              no-view
              decoding="async"
            />
          </div>
        </template>
        <div class="pi-backdrop-veil"></div>

        <!-- 左下角实景标注 + 右侧竖向页码进度轨 -->
        <div v-if="activeCourse" class="pi-stage-hud">
          <div class="pi-scene-caption">
            <span>{{ activeCourse.number }} / {{ pad(filtered.length) }}</span>
            <i></i>
            <span>{{ activeCourse.edition.sceneCaption }}</span>
          </div>

          <div class="pi-rail" role="navigation" aria-label="切换展陈课程">
            <button
              v-for="(course, idx) in filtered"
              :key="course.path"
              type="button"
              :class="{ active: idx === activeSlide }"
              :title="`${course.number} ${course.title}`"
              :aria-label="`跳转到 ${course.title}`"
              @click="jumpToSlide(idx)"
            >
              <span>{{ course.number }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 前景独立满屏课程画幅（每门课拥有独立空间与顺滑浮现动效） -->
      <div class="pi-slides">
        <article
          v-for="(course, idx) in filtered"
          :key="course.path"
          :ref="(el) => setSlideRef(el, idx)"
          :data-slide-index="idx"
          class="pi-card pi-slide course-hue"
          :class="{ 'is-current': idx === activeSlide }"
          :style="{ '--h': course.hue, '--ed-cloth': course.edition.cloth }"
        >
          <div class="pi-slide-inner">
            <div class="pi-slide-book">
              <!-- 移动端独立实景背图（窄屏无吸顶背景时作为 A4 讲义背后实景横幅） -->
              <div class="pi-mobile-scene" aria-hidden="true">
                <img class="sp-scene-photo" :src="withBase(course.edition.scene)" alt="" no-view loading="lazy" decoding="async" />
              </div>
              <RouteLink :to="course.path" class="pi-book-link" :aria-label="`进入《${course.title}》`">
                <CourseSheet
                  :title="course.title"
                  size="spread"
                  state="standalone"
                />
              </RouteLink>
            </div>

            <div class="pi-slide-panel">
              <div class="pi-panel-top">
                <span class="pi-panel-no">{{ course.number }} / {{ pad(filtered.length) }}</span>
                <span v-if="course.tag" class="pi-panel-tag">{{ course.tag }}</span>
                <span class="pi-panel-scene">{{ course.edition.sceneCaption }}</span>
              </div>

              <h2 class="pi-slide-title">
                <RouteLink :to="course.path">{{ course.title }}</RouteLink>
              </h2>
              <div class="pi-slide-en" lang="en">{{ course.edition.en }}</div>
              <p class="pi-slide-desc">{{ course.desc }}</p>

              <ol class="pi-chapters">
                <li v-for="chapter in course.preview" :key="chapter.path">
                  <RouteLink :to="chapter.path" :title="chapter.desc || chapter.title" :aria-label="chapter.title">
                    <span class="pi-ch-no">{{ chapter.number }}</span>
                    <span>{{ chapter.name }}</span>
                  </RouteLink>
                </li>
              </ol>

              <footer class="pi-card-foot">
                <span class="pi-meta">
                  {{ course.chapters.length }} 篇 · {{ course.words >= 10000 ? `${(course.words / 10000).toFixed(1)} 万` : course.words }} 字
                </span>
                <div v-if="course.pdfs.length" class="pi-pdfs">
                  <RouteLink
                    v-for="document in course.pdfs"
                    :key="document.id"
                    :to="pdfLibraryLink({ pdf: document.id })"
                    class="action-text"
                    :aria-label="`查看 ${document.title} PDF`"
                    :title="document.title"
                  >
                    {{ course.pdfs.length === 1 ? `${pdfTypes[document.type]} PDF` : document.title }}
                    <ActionMark kind="external" />
                  </RouteLink>
                </div>
                <RouteLink :to="course.path" class="pi-enter-btn action-primary">
                  {{ course.chapters.length > course.preview.length ? `全部 ${course.chapters.length} 篇` : "进入课程" }}
                  <ActionMark kind="forward" />
                </RouteLink>
              </footer>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- 紧凑索引模式 / 搜索筛选结果模式 -->
    <div v-else-if="filtered.length" class="pi-container">
      <div class="pi-grid">
        <article v-for="course in filtered" :key="course.path" class="pi-card course-hue" :style="{ '--h': course.hue }">
          <div class="pi-card-head">
            <div>
              <span v-if="course.tag" class="pi-tag">{{ course.tag }}</span>
              <h2 class="pi-card-title"><RouteLink :to="course.path">{{ course.title }}</RouteLink></h2>
            </div>
            <span class="pi-index" aria-hidden="true">{{ course.number }}</span>
          </div>
          <p class="pi-card-desc">{{ course.desc }}</p>
          <ol class="pi-chapters">
            <li v-for="chapter in course.preview" :key="chapter.path">
              <RouteLink :to="chapter.path" :title="chapter.desc || chapter.title" :aria-label="chapter.title">
                <span class="pi-ch-no">{{ chapter.number }}</span>
                <span>{{ chapter.name }}</span>
              </RouteLink>
            </li>
          </ol>

          <footer class="pi-card-foot">
            <span class="pi-meta">
              {{ course.chapters.length }} 篇 · {{ course.words >= 10000 ? `${(course.words / 10000).toFixed(1)} 万` : course.words }} 字
            </span>
            <div v-if="course.pdfs.length" class="pi-pdfs">
              <RouteLink
                v-for="document in course.pdfs"
                :key="document.id"
                :to="pdfLibraryLink({ pdf: document.id })"
                class="action-text"
                :aria-label="`查看 ${document.title} PDF`"
                :title="document.title"
              >
                {{ course.pdfs.length === 1 ? `${pdfTypes[document.type]} PDF` : document.title }}
                <ActionMark kind="external" />
              </RouteLink>
            </div>
            <RouteLink :to="course.path" class="pi-more action-text">
              {{ course.chapters.length > course.preview.length ? `全部 ${course.chapters.length} 篇` : "进入课程" }}
              <ActionMark kind="external" />
            </RouteLink>
          </footer>
        </article>
      </div>
    </div>

    <!-- 底部最近更新 -->
    <div v-if="selected === '全部' && !keywords.length && recent.length" class="pi-container">
      <aside class="pi-latest" aria-labelledby="pi-latest">
        <div class="pi-latest-head">
          <h2 id="pi-latest" class="pi-card-title">最近更新</h2>
        </div>
        <ol class="pi-recent">
          <li v-for="item in recent" :key="item.path" class="course-hue" :style="{ '--h': item.hue }">
            <RouteLink :to="item.path" :title="item.desc || item.title">
              <time :datetime="item.date">{{ item.date }}</time>
              <span>{{ item.title }}</span>
              <span class="pi-recent-course">
                <i :style="{ background: item.cloth }" aria-hidden="true"></i>
                {{ item.course }}
              </span>
            </RouteLink>
          </li>
        </ol>
      </aside>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.post-index {
  width: 100%;
  padding-bottom: clamp(56px, 8vw, 110px);
  color: var(--ink-2);
  font: 400 15px/1.6 var(--font-ui);
  font-variant-numeric: tabular-nums lining-nums;
  letter-spacing: normal;

  &, * { box-sizing: border-box; }

  :where(a) {
    border: 0;
    color: inherit;
    text-decoration: none;
  }

  :where(a:not(.action-primary):hover, a:not(.action-primary):focus-visible) {
    color: var(--accent);
  }

  :where(button) {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  :where(h1, h2, p, ol, li, figure, dl, dd, dt) {
    margin: 0;
    padding: 0;
    border: 0;
    list-style: none;
  }

  :is(button, a, input):focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
}

.pi-container {
  width: min(1240px, 100% - 2 * clamp(1.1rem, 4.2vw, 4rem));
  margin-inline: auto;
}

/* 顶部简洁排印页头（已去除傅里叶波小组件） */
.pi-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px 48px;
  padding-block: clamp(38px, 4.8vw, 68px) clamp(26px, 3.2vw, 40px);

  .pi-hero-main { max-width: 620px; }

  .pi-title {
    color: var(--ink-1);
    font: 700 clamp(40px, 4.6vw, 64px)/1.14 var(--font-display);
    letter-spacing: 0.04em;
  }

  .pi-lead {
    margin-top: 14px;
    font: 16px/1.78 var(--font-reading);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .pi-stats {
    display: flex;
    align-items: center;
  }
}

.pi-stat {
  & + & {
    margin-inline-start: clamp(14px, 1.8vw, 28px);
    padding-inline-start: clamp(14px, 1.8vw, 28px);
    border-inline-start: 1px solid var(--rule);
  }

  dt { color: var(--ink-3); font-size: 12.5px; }

  dd {
    margin-top: 5px;
    color: var(--ink-1);
    font: 500 clamp(22px, 2.2vw, 30px)/1.2 var(--font-mono);
    white-space: nowrap;
  }

  small { margin-left: 4px; color: var(--ink-3); font: 13px var(--font-ui); }
}

.pi-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--rule-strong);
  font-size: 14px;
}

.pi-filters {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 clamp(16px, 2.2vw, 32px);
  color: var(--ink-3);

  &::before {
    content: "";
    position: absolute;
    left: 0;
    bottom: 0;
    height: 2px;
    width: var(--f-w, 0);
    translate: var(--f-x, 0) 0;
    border-radius: 2px;
    background: var(--accent);
    opacity: 0;
    pointer-events: none;
    transition: translate 260ms cubic-bezier(.22, .85, .22, 1), width 220ms cubic-bezier(.22, .85, .22, 1), opacity 140ms ease;
  }

  &.has-marker::before { opacity: 1; }

  button {
    position: relative;
    min-height: 40px;
    transition: color 150ms ease;

    &:hover { color: var(--ink-1); }

    &[aria-pressed="true"] {
      color: var(--accent);
      font-weight: 600;
    }
  }
}

.pi-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.pi-search {
  display: flex;
  gap: 9px;
  align-items: center;
  width: 220px;
  max-width: 100%;
  border-bottom: 1px solid var(--rule-strong);
  color: var(--ink-3);

  &:focus-within { border-color: var(--accent); color: var(--accent); }

  svg { width: 17px; height: 17px; fill: none; stroke: currentcolor; stroke-width: 1.5; }

  input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-1);
    font: inherit;

    &::placeholder { color: var(--ink-3); }
  }
}

.pi-view-switch {
  display: grid;
  position: relative;
  grid-template-columns: repeat(2, 1fr);
  padding: 3px;
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  background: var(--bg-2);

  &::before {
    content: "";
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc(50% - 3px);
    border-radius: 8px;
    background: var(--accent);
    box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
    transition: transform 280ms cubic-bezier(.22, .82, .25, 1), background-color 220ms ease;
  }

  &.is-index::before { transform: translateX(100%); }

  button {
    position: relative;
    padding: 5px 14px;
    border-radius: 8px;
    font: 500 13px/1.3 var(--font-ui);
    color: var(--ink-3);
    transition: color 180ms ease, transform 100ms ease;

    &:hover { color: var(--ink-1); }
    &:active { transform: scale(.97); }
    &[aria-pressed="true"] { color: var(--accent-fg); }
  }
}

/* 开篇快速跳转目录 */
.pi-quick-dir {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px 14px;
  padding-block: 22px 30px;
}

.pi-qd-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 11px;
  border: 1px solid var(--rule);
  border-radius: 5px;
  background: var(--bg-2);
  text-align: left;
  transition: border-color 160ms ease, background-color 160ms ease, transform 180ms ease;

  &:hover, &.active {
    border-color: var(--accent);
    background: var(--bg-elevated);
    transform: translateY(-1px);
  }

  .pi-qd-no { font: 500 11.5px/1 var(--font-mono); color: var(--ink-3); flex: none; }
  .pi-qd-bar { width: 4px; height: 16px; border-radius: 2px; background: var(--item-cloth); flex: none; }
  .pi-qd-title {
    font: 600 13.5px/1.25 var(--font-reading);
    color: var(--ink-1);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small { margin-left: auto; font: 400 11.5px/1 var(--font-mono); color: var(--ink-3); flex: none; }
}

.pi-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.pi-empty {
  padding-block: 64px;
  color: var(--ink-3);
  text-align: center;

  button { padding: 8px; color: var(--accent); text-decoration: underline; }
}

/* =========================================================
   逐卷实景滚动展陈舞台（仿 Stripe 滚屏切换背景图）
   ========================================================= */
.pi-cinema {
  position: relative;
  width: 100%;

  // 展陈区上下边缘自然羽化融入主体纸页，消除与上下浅色/深色版块的接缝线
  &::before, &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    z-index: 1;
    pointer-events: none;
  }
  &::before {
    top: 0;
    height: clamp(64px, 8vh, 108px);
    background: linear-gradient(180deg, var(--bg-1) 0%, color-mix(in srgb, var(--bg-1) 55%, transparent) 46%, transparent 100%);
  }
  &::after {
    bottom: 0;
    height: clamp(64px, 8vh, 108px);
    background: linear-gradient(0deg, var(--bg-1) 0%, color-mix(in srgb, var(--bg-1) 55%, transparent) 46%, transparent 100%);
  }
}

.pi-backdrop-sticky {
  position: sticky;
  top: var(--navbar-height);
  height: calc(100dvh - var(--navbar-height));
  width: 100%;
  overflow: hidden;
  z-index: 0;
  background: var(--pi-stage-bg);
  transition: background-color 480ms ease;
}

.pi-backdrop-layer {
  position: absolute;
  inset: 0;
  opacity: 0;
  filter: var(--pi-photo-filter);
  transform: scale(1.045);
  transition: opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 880ms cubic-bezier(0.22, 1, 0.36, 1), filter 360ms ease;
  will-change: opacity, transform;

  &.is-active {
    opacity: var(--pi-photo-opacity);
    transform: scale(1);
  }

  .sp-scene-photo {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.pi-backdrop-veil {
  position: absolute;
  inset: 0;
  background: var(--pi-veil);
  pointer-events: none;
  transition: background 480ms ease;
}

.pi-stage-hud {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.pi-scene-caption {
  position: absolute;
  left: clamp(1.25rem, 3.6vw, 3.2rem);
  bottom: 1.5rem;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  border: 1px solid var(--pi-hud-border);
  border-radius: 6px;
  background: var(--pi-hud-bg);
  backdrop-filter: blur(10px);
  color: var(--pi-hud-ink);
  font: 400 12px/1.2 var(--font-mono);
  letter-spacing: 0.06em;

  i { display: inline-block; width: 16px; height: 1px; background: var(--pi-hud-line); }
}

.pi-rail {
  position: absolute;
  right: clamp(1rem, 2.4vw, 2.2rem);
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: auto;

  button {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 3px 0;
    color: var(--pi-rail-ink);
    font: 500 11px/1 var(--font-mono);
    transition: color 180ms ease;

    &::after {
      content: "";
      display: block;
      width: 14px;
      height: 1.5px;
      background: currentColor;
      transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease;
    }

    &:hover { color: var(--pi-rail-hover); }

    &.active {
      color: var(--pi-rail-active);
      &::after { width: 28px; height: 2px; }
    }
  }
}

.pi-slides {
  position: relative;
  z-index: 2;
  margin-top: calc(-1 * (100dvh - var(--navbar-height)));
  pointer-events: none;
}

.pi-slide {
  position: relative;
  min-height: calc(100dvh - var(--navbar-height));
  display: flex;
  align-items: center;
  padding-block: clamp(32px, 5vh, 64px);
  scroll-margin-top: var(--navbar-height);
  pointer-events: none;
}

.pi-mobile-scene { display: none; }

.pi-slide-inner {
  width: min(1120px, 100% - 2 * clamp(1.25rem, 5vw, 5.5rem));
  margin-inline: auto;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: clamp(32px, 5vw, 76px);
  opacity: 0.78;
  transform: translateY(12px);
  transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1), transform 460ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: auto;
}

.pi-slide.is-current .pi-slide-inner {
  opacity: 1;
  transform: translateY(0);
}

.pi-slide-book {
  display: flex;
  justify-content: center;
  padding: 12px 16px 24px;
}

.pi-book-link {
  display: block;
  border-radius: 2px;
}

.pi-slide-panel {
  position: relative;
  padding: clamp(24px, 3vw, 38px);
  border: 1px solid var(--pi-panel-border);
  border-radius: 6px;
  background: var(--pi-panel-bg);
  backdrop-filter: blur(22px);
  box-shadow: var(--pi-panel-shadow);
  color: var(--ink-2);

  &::before {
    content: "";
    position: absolute;
    top: -1px;
    left: 0;
    right: 0;
    height: 3px;
    background: var(--ed-cloth);
  }
}

.pi-panel-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 10px;
  font: 500 12px/1.2 var(--font-mono);
}

.pi-panel-no { color: var(--accent); letter-spacing: 0.08em; }
.pi-panel-tag { color: var(--cloth); font-family: var(--font-ui); }
.pi-panel-scene { margin-left: auto; color: var(--ink-3); font-family: var(--font-ui); font-size: 12px; }

.pi-slide-title {
  color: var(--ink-1);
  font: 700 clamp(28px, 2.8vw, 38px)/1.2 var(--font-display);
  letter-spacing: 0.02em;
}

.pi-slide-en {
  margin-top: 4px;
  font: italic 400 14.5px/1.3 var(--font-reading);
  color: var(--ink-3);
}

.pi-slide-desc {
  margin-top: 14px;
  font: 15.5px/1.75 var(--font-reading);
  color: var(--ink-2);
  text-wrap: pretty;
}

.pi-enter-btn {
  min-height: 40px;
  padding: 5px 7px 5px 16px;
  font-size: 13.5px;
}

/* 紧凑 3 栏索引模式 */
.pi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(38px, 4.4vw, 62px) clamp(28px, 3.6vw, 52px);
  padding-top: 28px;
}

.pi-grid .pi-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding-top: 22px;
  border-top: 1px solid var(--rule-strong);

  &::before {
    content: "";
    position: absolute;
    inset: -1px auto auto 0;
    width: 40px;
    height: 3px;
    background: var(--cloth);
  }
}

.pi-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  .pi-tag { display: block; margin-bottom: 4px; color: var(--cloth); font-size: 13px; }
}

.pi-card-title {
  color: var(--ink-1);
  font: 700 clamp(21px, 1.8vw, 25px)/1.35 var(--font-display);
}

.pi-card-desc {
  margin-top: 10px;
  color: var(--ink-3);
  font: 14.5px/1.72 var(--font-reading);
}

.pi-index {
  color: var(--cloth);
  font: 500 clamp(40px, 3.3vw, 52px)/1 var(--font-mono);
  letter-spacing: -0.05em;

  @supports (-webkit-text-stroke: 1px currentcolor) {
    color: transparent;
    -webkit-text-stroke: 1px var(--cloth);
  }
}

.post-index .pi-chapters,
.post-index .pi-recent {
  margin-block: 14px;

  a {
    display: grid;
    grid-template-columns: 3.6ch 1fr;
    align-items: baseline;
    gap: 9px;
    margin-inline: -8px;
    padding: 8px 8px;
    border-radius: 5px;
    font-size: 14.5px;
    line-height: 1.48;
    overflow-wrap: anywhere;

    &:hover,
    &:focus-visible { background: var(--surface-hover); }
    &:active { background: var(--surface-active); }
  }
}

.pi-ch-no {
  color: var(--cloth);
  font: 12.5px var(--font-mono);
  white-space: nowrap;
}

.pi-card-foot,
.pi-pdfs,
.pi-pdfs a,
.pi-more {
  display: flex;
  flex-wrap: wrap;
  gap: 0 8px;
  align-items: center;
}

.pi-card-foot {
  justify-content: space-between;
  gap: 8px 16px;
  margin-top: auto;
  padding-top: 12px;
  border-top: var(--rule-dotted);
  color: var(--ink-3);
  font-size: 13px;

  .action-text { min-height: 36px; font-size: 13.5px; }
}

.pi-latest {
  margin-top: clamp(48px, 6vw, 76px);
  padding-top: 24px;
  border-top: 1px solid var(--rule-strong);

  .pi-latest-head { margin-bottom: 10px; }

  .pi-recent a {
    grid-template-columns: 7.5rem 1fr auto;
    gap: 18px;
    padding-block: 14px;
    border-top: 1px solid var(--rule);
    border-radius: 0;
  }

  time { color: var(--ink-3); font: 13px var(--font-mono); }
}

.pi-recent-course {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ink-3);
  font-size: 13px;
  i { width: 8px; height: 8px; border-radius: 2px; }
}

@media (max-width: 1080px) {
  .pi-quick-dir { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pi-rail { display: none; }
}

@media (max-width: 860px) {
  .pi-backdrop-sticky { display: none; }
  .pi-slides { margin-top: 0; }
  .pi-cinema { border: 0; }

  .pi-slide {
    min-height: 0;
    padding-block: 0 28px;
    display: block;
  }

  .pi-slide-inner {
    width: min(1240px, 100% - 2 * 1.1rem);
    grid-template-columns: 1fr;
    gap: 0;
    opacity: 1;
    transform: none;
    border: 1px solid var(--rule-strong);
    border-radius: 6px;
    overflow: hidden;
    background: var(--bg-elevated);
  }

  .pi-slide-book {
    position: relative;
    overflow: hidden;
    padding: 30px 16px 36px;
  }

  .pi-mobile-scene {
    display: block;
    position: absolute;
    inset: 0;
    z-index: 0;
    background: var(--pi-stage-bg);
    pointer-events: none;

    .sp-scene-photo {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      opacity: var(--pi-photo-opacity);
    }
    &::after {
      content: "";
      position: absolute;
      inset: 0;
      background: var(--pi-mobile-veil);
    }
  }

  .pi-book-link {
    position: relative;
    z-index: 2;
  }

  .pi-slide-panel {
    border: 0;
    border-radius: 0;
    box-shadow: none;
    backdrop-filter: none;
    background: var(--bg-elevated);
  }

  .pi-controls { width: 100%; justify-content: space-between; }
  .pi-search { flex: 1; max-width: none; font-size: 16px; }
}

@media (max-width: 680px) {
  .pi-quick-dir { grid-template-columns: 1fr; }
  .pi-grid { grid-template-columns: 1fr; }
  .pi-hero { padding-block: 28px 20px; }
  .pi-stat + .pi-stat { margin-inline-start: 3vw; padding-inline-start: 3vw; }
  .pi-stat dd { font-size: clamp(18px, 5.4vw, 24px); }

  .pi-filters {
    width: 100%;
    justify-content: space-between;
    gap: 0 6px;
    font-size: clamp(12px, 3.45vw, 14px);
  }

  .pi-latest .pi-recent a {
    grid-template-columns: 1fr auto;
    gap: 6px;
    padding-block: 12px;
  }

  .pi-latest .pi-recent a > span:first-of-type { grid-column: 1 / -1; grid-row: 2; }
}

@media (prefers-reduced-motion: reduce) {
  .pi-backdrop-layer,
  .pi-slide-inner,
  .pi-filters::before,
  .pi-view-switch::before { transition: none; }
}
</style>
