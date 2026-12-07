<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { onContentUpdated, RouteLink, useRoute } from "vuepress/client";

const route = useRoute();
const host = ref();
const isChapter = computed(() => /^\/post\/[^/]+\/[^/]+\.html$/.test(route.path));
const target = computed(() => `/notes/editor.html?chapter=${encodeURIComponent(route.path)}`);

function attach() {
  host.value = null;
  if (!isChapter.value) return;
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
  <Teleport v-if="host && isChapter" :to="host">
    <nav aria-label="本章笔记工具" class="note-actions">
      <RouteLink :to="target">编辑笔记</RouteLink>
    </nav>
  </Teleport>
</template>

<style scoped>
.note-actions { display: flex; gap: .45rem 1rem; flex-wrap: wrap; margin: .55rem 0 .8rem; font-size: .92rem; }
.note-actions a { padding-block: .22rem; }
</style>
