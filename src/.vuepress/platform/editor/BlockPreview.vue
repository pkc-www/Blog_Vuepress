<script setup>
import { computed } from "vue";
import DiagramPreview from "./DiagramPreview.vue";
import { renderBlock } from "./preview.mjs";
const props = defineProps({ raw: { type: String, required: true }, image: { type: Function, required: true } });
const diagram = computed(() => props.raw.match(/^\s*(`{3,}|~{3,})mermaid[^\S\r\n]*\r?\n([\s\S]*?)\r?\n\1\s*$/i)?.[2]);
const markup = computed(() => renderBlock(props.raw, props.image));
</script>
<template>
  <DiagramPreview v-if="diagram" :code="diagram" />
  <div v-else-if="markup.trim()" v-html="markup" />
  <span v-else>空段落</span>
</template>
