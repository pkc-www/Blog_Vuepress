<script setup>
import { computed, defineAsyncComponent, h, nextTick, onMounted, ref, watch } from "vue";
import { RouteLink, useRoute, withBase } from "vuepress/client";
import pdfs from "@temp/pdf-library.js";
import { chapterKey, isExternalPdf, pdfLibraryLink, pdfSourceUrl, pdfsForChapter, pdfTypes } from "./library.mjs";
import { getCourseEdition } from "../../components/course-editions.mjs";
import ActionMark from "../../components/ActionMark.vue";

const PdfReader = defineAsyncComponent({
  loader: () => import("./PdfReader.vue"),
  loadingComponent: { render: () => h("p", { class: "pdf-loading", role: "status" }, "正在加载 PDF 查看器…") },
  errorComponent: { render: () => h("p", { class: "pdf-loading", role: "alert" }, "查看器加载失败。请在新窗口打开或下载 PDF。") },
});

const route = useRoute();
const query = ref("");
const course = ref("");
const type = ref("");
const mounted = ref(false);
const readerExpanded = ref(false);
const expandButton = ref(null);
// The static HTML has no query string. Apply it after Vue hydrates the catalog.
onMounted(() => { mounted.value = true; });

const chapter = computed(() => mounted.value ? chapterKey(route.query.chapter) : "");
const sourceList = computed(() => chapter.value ? pdfsForChapter(pdfs, chapter.value) : pdfs);
const selected = computed(() => mounted.value ? pdfs.find(({ id }) => route.query.pdf === id) : undefined);
watch(() => selected.value?.id, () => { readerExpanded.value = false; });
const restoreExpandFocus = () => { void nextTick(() => expandButton.value?.focus({ preventScroll: true })); };
const selectedEdition = computed(() => selected.value ? getCourseEdition(selected.value.course) : null);
const courses = computed(() => [...new Set(sourceList.value.map(({ course }) => course))]);

const groups = computed(() => {
  const term = query.value.trim().normalize("NFKC").toLowerCase();
  const grouped = new Map();
  for (const document of sourceList.value) {
    if (course.value && document.course !== course.value) continue;
    if (type.value && document.type !== type.value) continue;
    const label = [document.title, document.course, document.chapterTitle, pdfTypes[document.type]].join(" ");
    if (term && !label.normalize("NFKC").toLowerCase().includes(term)) continue;
    if (!grouped.has(document.course)) grouped.set(document.course, []);
    grouped.get(document.course).push(document);
  }
  return [...grouped].map(([name, documents]) => ({
    name,
    edition: getCourseEdition(name),
    documents,
  }));
});

const sizeLabel = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const totalBytes = computed(() => sourceList.value.reduce((sum, item) => sum + (item.bytes ?? 0), 0));
const hasFilter = computed(() => !!(query.value.trim() || course.value || type.value));
const resetFilters = () => { query.value = ""; course.value = ""; type.value = ""; };
</script>

<template>
  <section class="pdf-library" :class="{ 'is-reader': !!selected }" aria-label="课程 PDF 资料">
    <!-- 站内 PDF 阅读视图 -->
    <template v-if="selected">
      <div class="library-back">
        <RouteLink class="back-pill" :to="pdfLibraryLink({ chapter })">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
          <span>返回资料列表</span>
        </RouteLink>
      </div>

      <header class="reader-heading" :style="{ '--doc-cloth': selectedEdition?.cloth ?? 'var(--accent)' }">
        <div class="reader-title-wrap">
          <p class="pdf-kicker">
            <i aria-hidden="true"></i>
            <span>{{ selected.course }}</span>
            <span>·</span>
            <span>{{ pdfTypes[selected.type] }}</span>
            <span>·</span>
            <span>{{ sizeLabel(selected.bytes) }}</span>
          </p>
          <h1>{{ selected.title }}</h1>
        </div>
        <div class="pdf-links">
          <button
            ref="expandButton"
            type="button"
            class="action-preview pdf-expand-btn"
            :aria-expanded="readerExpanded"
            aria-label="网页内全屏阅读"
            @click="readerExpanded = true"
          >
            <ActionMark kind="expand" />
            <span>全屏阅读</span>
          </button>
          <a class="action-text" :href="pdfSourceUrl(selected, withBase)" target="_blank" rel="noopener noreferrer">
            新窗口打开 <ActionMark kind="external" />
          </a>
          <a
            class="download action-primary"
            :href="pdfSourceUrl(selected, withBase)"
            :download="`${selected.title}.pdf`"
            :target="isExternalPdf(selected) ? '_blank' : undefined"
            :rel="isExternalPdf(selected) ? 'noopener noreferrer' : undefined"
          >
            下载 PDF <ActionMark kind="forward" />
          </a>
        </div>
      </header>

      <ClientOnly>
        <PdfReader
          :key="selected.id"
          v-model:expanded="readerExpanded"
          :source="pdfSourceUrl(selected, withBase)"
          :title="selected.title"
          :course="selected.course"
          @close="restoreExpandFocus"
        />
      </ClientOnly>
    </template>

    <!-- PDF 资料目录视图 -->
    <template v-else>
      <div v-if="chapter" class="library-back">
        <RouteLink class="back-pill" :to="chapter">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
          <span>返回章节</span>
        </RouteLink>
        <RouteLink class="action-text" :to="pdfLibraryLink()">
          全部课程资料 <ActionMark kind="external" />
        </RouteLink>
      </div>

      <header class="pdf-hero">
        <div class="pdf-hero-main">
          <h1 class="pdf-title">PDF 资料库</h1>
          <p class="pdf-lead">清华大学电机系手写课程笔记、推导讲义与公开整理 PDF，支持站内高清水印阅读与离线下载。</p>
        </div>
        <dl class="pdf-stats">
          <div class="pdf-stat">
            <dt>已归档</dt>
            <dd>{{ String(sourceList.length).padStart(2, "0") }}<small>份</small></dd>
          </div>
          <div class="pdf-stat">
            <dt>涉及课程</dt>
            <dd>{{ String(courses.length).padStart(2, "0") }}<small>门</small></dd>
          </div>
          <div class="pdf-stat">
            <dt>总容量</dt>
            <dd>{{ sizeLabel(totalBytes) }}</dd>
          </div>
        </dl>
      </header>

      <div v-if="sourceList.length" class="pdf-filters">
        <label class="pdf-search">
          <span class="field-label">搜索资料</span>
          <span class="search-box">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="6" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <input v-model="query" type="search" placeholder="按标题、课程或章节搜索">
          </span>
        </label>
        <label v-if="!chapter" class="pdf-select-field">
          <span class="field-label">课程</span>
          <select v-model="course">
            <option value="">全部课程</option>
            <option v-for="name in courses" :key="name">{{ name }}</option>
          </select>
        </label>
        <label class="pdf-select-field">
          <span class="field-label">类型</span>
          <select v-model="type">
            <option value="">全部类型</option>
            <option v-for="(label, id) in pdfTypes" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
        <button v-if="hasFilter" type="button" class="pdf-reset" @click="resetFilters">重置筛选</button>
      </div>

      <section
        v-for="group in groups"
        :key="group.name"
        class="pdf-group"
        :style="{ '--doc-cloth': group.edition.cloth }"
      >
        <header class="pdf-group-head">
          <i class="pdf-group-bar" aria-hidden="true"></i>
          <h2>{{ group.name }}</h2>
          <span class="pdf-group-en" lang="en">{{ group.edition.en }}</span>
          <span class="pdf-group-count">{{ group.documents.length }} 份</span>
        </header>

        <ul class="pdf-list">
          <li v-for="document in group.documents" :key="document.id" class="pdf-row">
            <RouteLink
              class="pdf-thumb"
              :to="pdfLibraryLink({ chapter, pdf: document.id })"
              tabindex="-1"
              aria-hidden="true"
            >
              <span class="pdf-thumb-back"></span>
              <span class="pdf-thumb-sheet">
                <img class="sp-cover-art" :src="withBase(group.edition.cover)" alt="" no-view loading="lazy" decoding="async" />
              </span>
            </RouteLink>

            <div class="pdf-row-main">
              <h3>
                <RouteLink :to="pdfLibraryLink({ chapter, pdf: document.id })">{{ document.title }}</RouteLink>
              </h3>
              <p class="pdf-meta">
                <span class="pdf-type-tag">{{ pdfTypes[document.type] }}</span>
                <span class="pdf-size">{{ sizeLabel(document.bytes) }}</span>
                <span v-if="document.chapterTitle" class="pdf-chapter">· {{ document.chapterTitle }}</span>
              </p>
            </div>

            <div class="pdf-links">
              <a
                class="action-text"
                :href="pdfSourceUrl(document, withBase)"
                :download="`${document.title}.pdf`"
                :target="isExternalPdf(document) ? '_blank' : undefined"
                :rel="isExternalPdf(document) ? 'noopener noreferrer' : undefined"
                :aria-label="`下载 ${document.title}`"
              >
                下载 <ActionMark kind="external" />
              </a>
              <RouteLink
                class="action-primary pdf-open-btn"
                :to="pdfLibraryLink({ chapter, pdf: document.id })"
                :aria-label="`查看 ${document.title}`"
              >
                查看 <ActionMark kind="forward" />
              </RouteLink>
            </div>
          </li>
        </ul>
      </section>

      <p v-if="!groups.length" class="pdf-empty" role="status">
        {{ sourceList.length ? '没有符合条件的资料。' : chapter ? '本章暂无已发布的 PDF。' : '暂无已发布的课件或手写笔记。' }}
      </p>
    </template>
  </section>
</template>

<style>
.note-tool-page.pdf-library-page {
  --content-width: 76rem;
}
.note-tool-page.pdf-library-page:has(.pdf-library.is-reader) {
  --content-width: 88rem;
}
.pdf-library-page .vp-page-title {
  display: none;
}
</style>

<style lang="scss" scoped>
.pdf-library {
  min-width: 0;
  padding: clamp(24px, 3.6vw, 48px) 0 clamp(48px, 6vw, 88px);
  color: var(--ink-2);
  font: 400 15px/1.6 var(--font-ui);
  font-variant-numeric: tabular-nums lining-nums;

  &, * { box-sizing: border-box; }
  h1, h2, h3, p, ul, li, dl, dt, dd { margin: 0; padding: 0; border: 0; list-style: none; }

  &.is-reader {
    padding: clamp(12px, 1.6vw, 20px) 0 16px;
  }
}

/* 顶部排印页头（与博文大全统一视觉节奏） */
.pdf-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 22px 44px;
  padding-bottom: clamp(24px, 3vw, 36px);
}

.pdf-hero-main { max-width: 600px; }

.pdf-title {
  color: var(--ink-1);
  font: 700 clamp(36px, 4.4vw, 56px)/1.14 var(--font-display);
  letter-spacing: 0.04em;
}

.pdf-library .pdf-lead {
  margin-top: 12px;
  color: var(--ink-3);
  font: 15.5px/1.78 var(--font-reading);
  text-wrap: pretty;
}

.pdf-stats {
  display: flex;
  align-items: center;
}

.pdf-library .pdf-stat + .pdf-stat {
  margin-inline-start: clamp(16px, 2vw, 28px);
  padding-inline-start: clamp(16px, 2vw, 28px);
  border-inline-start: 1px solid var(--rule-strong);
}

.pdf-library .pdf-stat {
  dt { color: var(--ink-3); font-size: 12.5px; }
  dd {
    margin-top: 5px;
    color: var(--ink-1);
    font: 500 clamp(20px, 2vw, 28px)/1.2 var(--font-mono);
    white-space: nowrap;
  }
  small { margin-left: 4px; color: var(--ink-3); font: 13px var(--font-ui); }
}

/* 统一筛选工具条 */
.pdf-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px 18px;
  padding-bottom: 18px;
  margin-bottom: 28px;
  border-bottom: 1px solid var(--rule-strong);
}

.pdf-filters label {
  display: grid;
  gap: 6px;
}

.field-label {
  font: 500 12px/1.2 var(--font-mono);
  letter-spacing: 0.06em;
  color: var(--ink-3);
}

.pdf-search {
  flex: 1 1 17rem;
  min-width: 0;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  min-height: 42px;
  border: 1px solid var(--rule-strong);
  border-radius: 10px;
  background: var(--bg-2);
  color: var(--ink-3);
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 180ms ease;

  &:focus-within {
    border-color: var(--accent);
    background: var(--bg-elevated);
    box-shadow: 0 0 0 3px var(--accent-soft);
    color: var(--accent);
  }

  svg {
    width: 16px;
    height: 16px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 40px;
    border: 0;
    background: transparent;
    color: var(--ink-1);
    font: inherit;
    outline: none;
    &::placeholder { color: var(--ink-3); }
  }
}

.pdf-select-field select {
  min-height: 42px;
  min-width: 10.5rem;
  padding: 0 12px;
  border: 1px solid var(--rule-strong);
  border-radius: 10px;
  background: var(--bg-2);
  color: var(--ink-1);
  font: inherit;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 180ms ease;

  &:hover { border-color: var(--ink-3); }
  &:focus {
    outline: none;
    border-color: var(--accent);
    background: var(--bg-elevated);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
}

.pdf-reset {
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--ink-2);
  font: 500 13.5px/1 var(--font-ui);
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease, background-color 160ms ease;

  &:hover { border-color: var(--accent); color: var(--accent); background: var(--surface-hover); }
}

/* 课程分组与 2D A4 缩略画卡 */
.pdf-group {
  & + & { margin-top: 34px; }
}

.pdf-group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 12px;

  h2 {
    color: var(--ink-1);
    font: 700 22px/1.3 var(--font-display);
    letter-spacing: 0.02em;
  }
}

.pdf-group-bar {
  display: inline-block;
  width: 4px;
  height: 18px;
  align-self: center;
  border-radius: 2px;
  background: var(--doc-cloth);
}

.pdf-group-en {
  font: italic 400 13.5px/1.3 var(--font-reading);
  color: var(--ink-3);
}

.pdf-group-count {
  margin-left: auto;
  font: 400 12.5px/1 var(--font-mono);
  color: var(--ink-3);
}

.pdf-list {
  display: grid;
  gap: 12px;
}

.pdf-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px 20px;
  padding: 16px 20px;
  border: 1px solid color-mix(in srgb, var(--rule-strong) 78%, transparent);
  border-radius: 12px;
  background: var(--bg-elevated);
  box-shadow: 0 2px 10px rgb(0 0 0 / 3%);
  transition: border-color 180ms ease, box-shadow 220ms ease, transform 220ms cubic-bezier(.22, 1, .36, 1);

  &:hover {
    border-color: var(--rule-strong);
    box-shadow: 0 10px 28px rgb(0 0 0 / 7%);
    .pdf-thumb-sheet { transform: translateY(-2px); }
    .pdf-thumb-back { transform: translate(4px, 4px) rotate(1.4deg); }
  }
}

.pdf-thumb {
  position: relative;
  display: block;
  width: 52px;
  height: 74px;
  flex: none;
  border: 0 !important;
}

.pdf-thumb-back {
  position: absolute;
  inset: 0;
  border-radius: 2px;
  border: 1px solid var(--sheet-border);
  background: var(--sheet-stack-1);
  transform: translate(3px, 3px) rotate(0.8deg);
  transition: transform 240ms cubic-bezier(.22, 1, .36, 1);
}

.pdf-thumb-sheet {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 2px;
  border: 1px solid var(--sheet-border);
  overflow: hidden;
  background: var(--doc-cloth);
  box-shadow: 0 3px 10px rgb(0 0 0 / 12%);
  transition: transform 240ms cubic-bezier(.22, 1, .36, 1);

  .sp-cover-art {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center bottom;
    display: block;
  }
}

.pdf-library .pdf-row-main {
  min-width: 0;

  h3 {
    color: var(--ink-1);
    font: 600 17.5px/1.38 var(--font-reading);
    overflow-wrap: anywhere;

    a {
      color: inherit;
      text-decoration: none;
      border: 0;
      &:hover { color: var(--accent); border-bottom-color: transparent; }
    }
  }
}

.pdf-library .pdf-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 6px;
  font-size: 13px;
  color: var(--ink-3);
}

.pdf-type-tag {
  padding: 2px 8px;
  border: 1px solid var(--rule);
  border-radius: 999px;
  background: var(--bg-2);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 1.4;
}

.pdf-size { font-family: var(--font-mono); font-size: 12.5px; }

.pdf-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
}

.pdf-open-btn {
  min-height: 40px;
  padding: 5px 7px 5px 16px;
  font-size: 14px;
}

/* 阅读器顶栏与返回胶囊 */
.library-back {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  margin-bottom: 18px;
}

.pdf-library .back-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 14px 0 10px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: var(--bg-2);
  color: var(--ink-2);
  font: 500 13.5px/1 var(--font-ui);
  text-decoration: none;
  transition: border-color 160ms ease, color 160ms ease, background-color 160ms ease;

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform 200ms cubic-bezier(.22, 1, .36, 1);
  }

  &:hover {
    border-color: var(--accent);
    border-bottom-color: var(--accent);
    color: var(--accent);
    background: var(--bg-elevated);
    svg { transform: translateX(-2px); }
  }
}

.pdf-library .reader-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 24px;
  padding-bottom: 18px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--rule);

  h1 {
    margin-top: 6px;
    color: var(--ink-1);
    font: 700 clamp(24px, 3vw, 34px)/1.28 var(--font-display);
    overflow-wrap: anywhere;
  }
}

.pdf-kicker {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font: 500 12.5px/1.2 var(--font-mono);
  color: var(--ink-3);

  i {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 2px;
    background: var(--doc-cloth);
  }
}

.pdf-library.is-reader .library-back {
  margin-bottom: 10px;
}

.pdf-library.is-reader .reader-heading {
  gap: 12px 20px;
  padding-bottom: 12px;
  margin-bottom: 14px;

  h1 {
    margin-top: 4px;
    font-size: clamp(22px, 2.5vw, 30px);
  }
}

.pdf-empty, .pdf-loading {
  padding: 36px 0;
  color: var(--ink-3);
  text-align: center;
}

@media (max-width: 720px) {
  .pdf-row {
    grid-template-columns: auto minmax(0, 1fr);
    padding: 14px;
  }
  .pdf-row .pdf-links {
    grid-column: 1 / -1;
    justify-content: flex-end;
    padding-top: 10px;
    border-top: var(--rule-dotted);
  }
  .pdf-select-field { flex: 1 1 8rem; select { width: 100%; min-width: 0; } }
  .pdf-search { flex-basis: 100%; }
  .pdf-library .pdf-stat + .pdf-stat { margin-inline-start: 14px; padding-inline-start: 14px; }
}
</style>
