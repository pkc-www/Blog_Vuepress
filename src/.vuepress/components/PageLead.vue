<script setup lang="ts">
// 文章摘要：把 frontmatter.description 显示在标题和信息行下面
// 必须放在 [vp-content] 外面：正文里的文字会进入批注索引（已保存批注的 pos 会整体偏移、开头的前文上下文失效），
// 也会被搜索再索引一遍。主题在标题和正文之间没有插槽，所以在标题区里挂一个节点，用 Teleport 渲染进去
import { onMounted, ref } from "vue";
import { onContentUpdated, useFrontmatter, useRoute, withBase } from "vuepress/client";

import { courseEditions } from "./course-editions.mjs";

const frontmatter = useFrontmatter<{ description?: string }>();
const route = useRoute();

const host = ref<HTMLElement | null>(null);
const text = ref("");

// 课程页已有正文介绍，只在标题旁保留小封面，避免再显示自动生成的重复摘要。
const cover = ref("");
// 换页时主题会整块重建标题区，这里跟着重新找；摘要在挂载时取一次，旧页面淡出时不会先换成新摘要
const attach = (): void => {
  const title = document.querySelector<HTMLElement>(".vp-page-title");
  if (!title) {
    host.value = null;
    return;
  }
  let el = title.querySelector<HTMLElement>(":scope > .vp-page-lead-host");
  if (!el) {
    el = document.createElement("div");
    el.className = "vp-page-lead-host";
  }
  const path = decodeURI(route.path);
  const course = path.match(/^\/post\/([^/]+)\/$/)?.[1];
  const edition = course && courseEditions[course as keyof typeof courseEditions];
  cover.value = edition ? withBase(edition.cover) : "";
  text.value = /^\/post\/[^/]+\/[^/]+\.html$/.test(path)
    ? String(frontmatter.value.description ?? "").trim()
    : "";
  if (cover.value) title.prepend(el);
  else title.insertBefore(el, title.querySelector(":scope > hr"));
  host.value = el;
};

onContentUpdated((reason) => {
  if (reason === "beforeUnmount") host.value = null;
  else attach();
});

onMounted(attach);
</script>

<template>
  <Teleport v-if="host && (cover || text)" :to="host">
    <img v-if="cover" class="course-plate" :src="cover" alt="" no-view width="56" height="78" />
    <p v-else class="vp-page-lead">{{ text }}</p>
  </Teleport>
</template>

<style scoped>
.course-plate {
  float: right;
  width: clamp(44px, 6vw, 56px);
  height: auto;
  aspect-ratio: 1 / 1.4;
  object-fit: cover;
  margin: .5rem 0 .5rem 1rem;
  border-radius: 2px;
}
</style>
