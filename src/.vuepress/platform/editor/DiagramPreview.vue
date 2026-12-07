<script setup>
import { onMounted, ref, watch } from "vue";
const props = defineProps({ code: { type: String, required: true } });
const html = ref("");
const error = ref("");
onMounted(() => watch(() => props.code, async (code, _, invalidate) => {
  let stale = false;
  invalidate(() => { stale = true; });
  html.value = "";
  error.value = "";
  try {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({ startOnLoad: false, securityLevel: "sandbox", suppressErrorRendering: true });
    const { svg } = await mermaid.render("draft-" + crypto.randomUUID(), code);
    if (!stale) html.value = svg;
  } catch {
    if (!stale) error.value = "图表语法未通过渲染，点击修改源码。";
  }
}, { immediate: true }));
</script>
<template>
  <div v-if="html" class="diagram" v-html="html" />
  <pre v-else>{{ code }}</pre>
  <small v-if="error" role="status">{{ error }}</small>
</template>
<style scoped>.diagram { pointer-events: none; } .diagram :deep(iframe) { width: 100%; border: 0; }</style>
