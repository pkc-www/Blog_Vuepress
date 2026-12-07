<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { withBase } from "vuepress/client";
import { useRouter } from "vue-router";
import chapters from "@temp/knowledge-catalog.js";
import chat from "./chat.html?raw";
import { mountChat } from "./chat.mjs";
import { createBrowserApi } from "./browser-api.mjs";
import "./chat.css";

const root = ref();
const markup = chat.replace("<h1>私有知识助手</h1>", "");
const router = useRouter();
let stop;
onMounted(() => {
  stop = mountChat(root.value, createBrowserApi(withBase("/knowledge/passages.json"), chapters), {
    replaceURL(url) {
      const chat = url.searchParams.get("chat");
      const { path, query, hash } = router.currentRoute.value;
      if ((query.chat ?? null) === chat) return;
      void router.replace({ path, hash, query: { ...query, chat: chat ?? undefined } });
    },
  });
});
onBeforeUnmount(() => stop?.());
</script>

<template>
  <section ref="root" class="assistant assistant-blog" v-html="markup" />
</template>

<style>
.assistant-blog {
  --paper: var(--vp-c-bg);
  --ink: var(--vp-c-text);
  --muted: var(--vp-c-text-mute);
  --line: var(--vp-c-border);
  --accent: var(--vp-c-accent);
  --accent-text: var(--vp-c-accent-text);
  line-height: 1.65;
}
.assistant-blog .buttons { display: flex; flex-wrap: wrap; gap: .5rem; }
.assistant-blog .assistant-title { justify-content: flex-end; }
.assistant-blog :is(input:not([type="checkbox"]), select, textarea, button) {
  box-sizing: border-box;
  min-height: 2.45rem;
  max-width: 100%;
  padding: .35rem .6rem;
  border: 1px solid var(--line);
  border-radius: .25rem;
  background: var(--paper);
  color: inherit;
  font: inherit;
}
.assistant-blog button { cursor: pointer; }
.assistant-blog button:disabled { opacity: .65; cursor: default; }
.assistant-blog :is(.primary, button[aria-current="page"]) { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
.assistant-blog .assistant-settings label { display: grid; gap: .4rem; margin-block: .6rem; }
.assistant-blog .assistant-settings .check { display: flex; }
.assistant-blog .assistant-settings button { margin-block-start: .5rem; }
.assistant-blog .history-panel { border-inline-end: 1px solid var(--line); padding-inline-end: .75rem; }
@media (max-width: 700px) {
  .assistant-blog .history-panel { border-inline-end: 0; padding-inline-end: 0; }
}
</style>
