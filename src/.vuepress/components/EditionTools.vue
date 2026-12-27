<script setup lang="ts">
import { computed, nextTick, ref, onMounted, onBeforeUnmount, watch } from "vue";
import { RouteLink, useRoute } from "vuepress/client";
import { useDarkMode } from "vuepress-theme-hope/client";
import { toolLinks } from "../links.js";

const route = useRoute();
const links = computed(() => {
  if (!/^\/post\/[^/]+\/[^/]+\.html$/.test(route.path)) return toolLinks;
  return toolLinks.map(item => item.link === "/notes/editor.html"
    ? { text: "编辑笔记", link: `${item.link}?chapter=${encodeURIComponent(route.path)}` }
    : item);
});
const { isDarkMode, status } = useDarkMode();
const menu = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const open = ref(false);
const close = () => { open.value = false; };
function dismiss(event: Event) {
  if (!menu.value?.contains(event.target as Node)) close();
}
function escape() {
  if (open.value) trigger.value?.focus();
  close();
}
async function openDown() {
  open.value = true;
  await nextTick();
  menu.value?.querySelector<HTMLElement>(".tool-links a")?.focus();
}
watch(() => route.fullPath, close);
onMounted(() => {
  document.addEventListener("pointerdown", dismiss);
  document.addEventListener("focusin", dismiss);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", dismiss);
  document.removeEventListener("focusin", dismiss);
});
</script>

<template>
  <div class="edition-tools">
    <div class="tool-dropdown hide-in-mobile" ref="menu" @keydown.esc="escape">
      <button ref="trigger" type="button" class="tool-trigger" :aria-expanded="open"
        :aria-controls="open ? 'edition-tool-links' : undefined"
        @click="open = !open" @keydown.down.prevent="openDown">
        工具
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
      </button>
      <div v-if="open" id="edition-tool-links" class="tool-links">
        <RouteLink v-for="item in links" :key="item.link" :to="item.link" @click="close">{{ item.text }}</RouteLink>
      </div>
    </div>
    <button type="button" class="edition-scheme" aria-label="切换深浅色" title="切换深浅色"
      @click="status = isDarkMode ? 'light' : 'dark'">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="edition-moon" d="M20.7 14.4A9 9 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1Z"/>
        <g class="edition-sun">
          <circle cx="12" cy="12" r="4.5"/>
          <path d="M12 1v2.5M12 20.5V23M1 12h2.5m17 0H23M4.2 4.2 6 6m12 12 1.8 1.8M4.2 19.8 6 18M18 6l1.8-1.8"/>
        </g>
      </svg>
    </button>
  </div>
</template>
