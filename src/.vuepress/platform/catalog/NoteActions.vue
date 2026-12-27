<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { onContentUpdated, RouteLink, useRoute } from "vuepress/client";
import pdfs from "@temp/pdf-library.js";
import { pdfLibraryLink, pdfsForChapter, pdfsForCourse } from "../pdfs/library.mjs";

const route = useRoute();
const host = ref();
const isChapter = computed(() => /^\/post\/[^/]+\/[^/]+\.html$/.test(route.path));
const target = computed(() => `/notes/editor.html?chapter=${encodeURIComponent(route.path)}`);
const relatedPdfs = computed(() => isChapter.value ? pdfsForChapter(pdfs, route.path) : pdfsForCourse(pdfs, route.path));
const hasTools = computed(() => isChapter.value || relatedPdfs.value.length > 0);

function attach() {
  host.value = null;
  if (!hasTools.value) return;
  const title = document.querySelector("main .vp-page-title");
  if (!title) return;
  const slot = title.querySelector(".note-actions-host") ?? document.createElement("div");
  slot.className = "note-actions-host";
  if (!slot.parentElement) title.insertBefore(slot, title.querySelector(":scope > hr"));
  host.value = slot;
}
onMounted(attach);
onContentUpdated((reason) => {
  if (reason === "beforeUnmount") host.value = null;
  else void nextTick(attach);
});
watch(() => route.path, () => void nextTick(attach), { flush: "post" });
</script>

<template>
  <Teleport v-if="host && hasTools" :to="host">
    <nav :aria-label="isChapter ? '本章笔记工具' : '课程资料'" class="note-actions">
      <RouteLink v-if="isChapter" class="mobile-editor" :to="target">编辑笔记</RouteLink>
      <RouteLink v-for="document in relatedPdfs" :key="document.id"
        :to="pdfLibraryLink({ chapter: isChapter ? route.path : undefined, pdf: document.id })">
        {{ isChapter && relatedPdfs.length === 1 ? '本章 PDF' : `${document.title} PDF` }}
      </RouteLink>
    </nav>
  </Teleport>
</template>

<style scoped>
.note-actions { display: flex; gap: .45rem 1rem; flex-wrap: wrap; margin: .55rem 0 .8rem; font-size: .92rem; }
.note-actions a { padding-block: .22rem; }
/* 窄屏的顶栏没有桌面工具菜单，保留当前章节的编辑链接。 */
@media (min-width: 720px) {
  .mobile-editor, .note-actions:not(:has(a:not(.mobile-editor))) { display: none; }
}
</style>
