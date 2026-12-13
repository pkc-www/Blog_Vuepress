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
const markup = chat.replace(
  "<h1>私有知识助手</h1>",
  '<p class="assistant-lead">基于本机浏览器 IndexedDB 独立运行的课程问答助手，可自动检索站内公开笔记段落并携带原文引文；密钥与对话仅保存在当前浏览器。</p>',
);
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
  <div class="assistant-shell">
    <section ref="root" class="assistant assistant-blog" v-html="markup" />
  </div>
</template>

<style>
.note-tool-page.assistant-page {
  --content-width: 72rem;
}
.assistant-page .vp-page-title {
  margin-bottom: 0;
  padding-top: clamp(24px, 3.6vw, 48px);
  padding-bottom: 0;
  border-bottom: 0 !important;
}
.assistant-page .vp-page-title h1 {
  margin-bottom: 10px;
  font: 700 clamp(36px, 4.4vw, 54px)/1.14 var(--font-display);
  letter-spacing: 0.04em;
  color: var(--ink-1);
}
.assistant-blog .assistant-title {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 28px;
  margin-bottom: 1.5rem;
  padding-bottom: 1.35rem;
  border-bottom: 1px solid var(--rule-strong);
}
.assistant-blog .assistant-lead {
  margin: 0;
  max-width: 44rem;
  font: 400 15.5px/1.75 var(--font-reading);
  color: var(--ink-3);
}
.assistant-blog {
  --paper: var(--bg-1);
  --ink: var(--ink-1);
  --muted: var(--ink-3);
  --line: var(--rule);
  --accent: var(--vp-c-accent);
  --accent-text: var(--vp-c-accent-text);
  line-height: 1.65;
}
.assistant-blog .buttons {
  display: flex;
  flex-wrap: wrap;
  gap: .55rem;
  flex: none;
}
.assistant-blog :is(input:not([type="checkbox"]), select, textarea) {
  box-sizing: border-box;
  min-height: 2.6rem;
  max-width: 100%;
  padding: .5rem .78rem;
  border: 1px solid var(--rule-strong);
  border-radius: 10px;
  background: var(--bg-2);
  color: var(--ink-1);
  font: inherit;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 180ms ease;
}
.assistant-blog :is(input:not([type="checkbox"]), select, textarea):focus {
  outline: none;
  border-color: var(--accent);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.assistant-blog button {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5rem;
  max-width: 100%;
  padding: .42rem .95rem;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: var(--bg-2);
  color: var(--ink-1);
  font: 500 .88rem/1.2 var(--font-ui);
  cursor: pointer;
  touch-action: manipulation;
  transition: border-color 160ms ease, background-color 180ms ease, color 160ms ease, transform 110ms ease;
}
.assistant-blog button:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
.assistant-blog button:active:not(:disabled) {
  transform: scale(.98);
}
.assistant-blog button:disabled {
  opacity: .55;
  cursor: default;
}
.assistant-blog .primary {
  padding: .5rem 1.35rem;
  border-radius: 10px;
  background: var(--accent);
  color: var(--accent-text);
  border-color: var(--accent);
  font-weight: 600;
}
.assistant-blog .primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--accent) 90%, var(--accent-text));
  color: var(--accent-text);
  border-color: var(--accent);
}
.assistant-blog #conversation-list button[aria-current="page"] {
  background: var(--accent);
  color: var(--accent-text);
  border-color: var(--accent);
  font-weight: 600;
}
.assistant-blog #settings-button[aria-expanded="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.assistant-blog .assistant-settings label {
  display: grid;
  gap: .4rem;
  margin-block: .75rem;
  font-size: .88rem;
  color: var(--ink-2);
}
.assistant-blog .assistant-settings .check {
  display: flex;
}
.assistant-blog .assistant-settings button {
  margin-block-start: .65rem;
}
</style>
