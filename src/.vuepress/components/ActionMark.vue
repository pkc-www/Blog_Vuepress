<script setup lang="ts">
defineProps<{ kind: "forward" | "external" | "download" | "expand" | "close" }>();
</script>

<template>
  <span class="action-mark" :class="'mark-' + kind" aria-hidden="true">
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"
      stroke-linecap="round" stroke-linejoin="round">
      <g v-if="kind === 'forward'">
        <path d="M3 10h14M11 4l6 6-6 6" />
        <path d="M3 10h14M11 4l6 6-6 6" transform="translate(-36 0)" />
      </g>
      <path v-else-if="kind === 'external'" d="M4 16 16 4M5 4h11v11" />
      <path v-else-if="kind === 'download'" d="M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4" />
      <path v-else-if="kind === 'expand'" d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" />
      <path v-else d="M4.5 4.5l11 11m0-11-11 11" />
    </svg>
  </span>
</template>
