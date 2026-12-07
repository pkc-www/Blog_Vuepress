<script setup>
import { defineAsyncComponent } from "vue";
import chapters from "@temp/knowledge-catalog.js";

const NoteEditor = defineAsyncComponent(() => import("./editor/NoteEditor.vue"));
</script>

<template>
  <div class="note-tools">
    <NoteEditor :chapters="chapters" />
  </div>
</template>
