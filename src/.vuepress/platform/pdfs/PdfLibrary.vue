<script setup>
import { computed, defineAsyncComponent, h, onMounted, ref } from "vue";
import { RouteLink, useRoute, withBase } from "vuepress/client";
import pdfs from "@temp/pdf-library.js";
import { chapterKey, pdfLibraryLink, pdfPath, pdfsForChapter, pdfTypes } from "./library.mjs";

const PdfReader = defineAsyncComponent({
  loader: () => import("./PdfReader.vue"),
  loadingComponent: { render: () => h("p", { role: "status" }, "正在加载 PDF 查看器…") },
  errorComponent: { render: () => h("p", { role: "alert" }, "查看器加载失败。请在新窗口打开或下载 PDF。") },
});
const route = useRoute();
const query = ref("");
const course = ref("");
const type = ref("");
const mounted = ref(false);
// The static HTML has no query string. Apply it after Vue hydrates the catalog.
onMounted(() => { mounted.value = true; });
const chapter = computed(() => mounted.value ? chapterKey(route.query.chapter) : "");
const sourceList = computed(() => chapter.value ? pdfsForChapter(pdfs, chapter.value) : pdfs);
const selected = computed(() => mounted.value ? pdfs.find(({ id }) => route.query.pdf === id) : undefined);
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
  return [...grouped];
});
const sizeLabel = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
</script>

<template>
  <section class="pdf-library" aria-label="课程 PDF 资料">
    <template v-if="selected">
      <div class="library-back">
        <RouteLink :to="pdfLibraryLink({ chapter })">← 返回资料列表</RouteLink>
      </div>
      <div class="reader-heading">
        <div>
          <p class="pdf-meta">{{ selected.course }} / {{ pdfTypes[selected.type] }}</p>
          <h2>{{ selected.title }}</h2>
        </div>
        <div class="pdf-links">
          <a :href="withBase(pdfPath(selected.id))" target="_blank" rel="noopener noreferrer">新窗口打开</a>
          <a class="download" :href="withBase(pdfPath(selected.id))" :download="`${selected.title}.pdf`">下载 PDF</a>
        </div>
      </div>
      <ClientOnly>
        <PdfReader :key="selected.id" :source="withBase(pdfPath(selected.id))" />
      </ClientOnly>
    </template>
    <template v-else>
      <p v-if="chapter" class="library-back">
        <RouteLink :to="chapter">← 返回章节</RouteLink>
        <RouteLink :to="pdfLibraryLink()">全部课程资料</RouteLink>
      </p>
      <div v-if="sourceList.length" class="pdf-filters">
        <label class="pdf-search">搜索资料<input v-model="query" type="search" placeholder="按标题或课程搜索"></label>
        <label v-if="!chapter">课程<select v-model="course">
          <option value="">全部课程</option>
          <option v-for="name in courses" :key="name">{{ name }}</option>
        </select></label>
        <label>类型<select v-model="type">
          <option value="">全部类型</option>
          <option v-for="(label, id) in pdfTypes" :key="id" :value="id">{{ label }}</option>
        </select></label>
      </div>
      <section v-for="[name, documents] in groups" :key="name" class="pdf-group">
        <h2>{{ name }}</h2>
        <ul>
          <li v-for="document in documents" :key="document.id">
            <div>
              <h3><RouteLink :to="pdfLibraryLink({ chapter, pdf: document.id })">{{ document.title }}</RouteLink></h3>
              <p class="pdf-meta">{{ pdfTypes[document.type] }} · {{ sizeLabel(document.bytes) }}<span v-if="document.chapterTitle"> · {{ document.chapterTitle }}</span></p>
            </div>
            <div class="pdf-links">
              <RouteLink :to="pdfLibraryLink({ chapter, pdf: document.id })" :aria-label="`查看 ${document.title}`">查看</RouteLink>
              <a :href="withBase(pdfPath(document.id))" :download="`${document.title}.pdf`" :aria-label="`下载 ${document.title}`">下载</a>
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
.pdf-library-page { --content-width: 76rem; }
</style>

<style scoped>
.pdf-library { min-width: 0; padding: .5rem 0 2rem; }
.pdf-filters, .reader-heading, .pdf-group li { display: flex; flex-wrap: wrap; align-items: end; gap: .7rem 1rem; }
.reader-heading, .pdf-group li { justify-content: space-between; align-items: center; }
.pdf-filters label { display: grid; gap: .28rem; font-size: .9rem; }
.pdf-search { flex: 1 1 16rem; }
.pdf-filters :is(input, select) {
  min-height: 2.6rem; min-width: 0; padding: .4rem .6rem; font: inherit;
  border: 1px solid var(--vp-c-border); border-radius: .3rem;
  color: var(--vp-c-text); background: var(--vp-c-bg);
}
.pdf-group ul { padding: 0; margin: 0; list-style: none; border-top: 1px solid var(--vp-c-border); }
.pdf-group li { padding: .9rem 0; border-bottom: 1px solid var(--vp-c-border); }
.pdf-group h3, .reader-heading h2 { margin: 0; overflow-wrap: anywhere; }
.pdf-meta { margin: .22rem 0 0; font-size: .88rem; color: var(--vp-c-text-mute); }
.reader-heading { padding-bottom: .8rem; }
.reader-heading h2 { border: 0; padding: 0; }
.library-back, .pdf-links { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem .9rem; }
.library-back { margin: 0 0 .65rem; }
.pdf-links a { display: inline-flex; min-height: 2.4rem; align-items: center; padding: 0 .5rem; }
.pdf-links .download { background: var(--vp-c-accent); color: var(--vp-c-accent-text); border-radius: .3rem; padding-inline: .8rem; }
.pdf-empty { padding: 1.2rem 0; color: var(--vp-c-text-mute); }
@media (max-width: 645px) {
  .pdf-filters label { flex: 1 1 8rem; }
  .pdf-filters .pdf-search { flex-basis: 100%; }
  .pdf-group .pdf-links a { padding-inline: .35rem; }
}
</style>
