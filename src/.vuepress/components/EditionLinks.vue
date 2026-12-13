<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import { RouteLink, useRoute } from "vuepress/client";
import { mainLinks } from "../links.js";

const route = useRoute();
const nav = ref<HTMLElement>();
const current = computed(() => mainLinks.findIndex(({ link }) => route.path.startsWith(link)));
const hovered = ref(-1);
const focused = ref(-1);
const target = computed(() => hovered.value >= 0 ? hovered.value
  : focused.value >= 0 ? focused.value : current.value);
let observer: ResizeObserver;
function slide() {
  const el = nav.value;
  if (!el) return;
  const link = el.querySelectorAll("a")[target.value];
  // 首页没有活动栏目。首次指向时就地显现，只有跨栏目才水平滑动。
  el.classList.toggle("is-tracking", !!link && el.classList.contains("has-marker"));
  el.classList.toggle("has-marker", !!link);
  if (!link) return;
  el.style.setProperty("--offset", link.offsetLeft + "px");
  el.style.setProperty("--length", link.offsetWidth + "px");
}
function focusLink(event: FocusEvent, index: number) {
  if ((event.currentTarget as HTMLElement).matches(":focus-visible")) {
    hovered.value = -1;
    focused.value = index;
  }
}
onMounted(() => {
  observer = new ResizeObserver(slide);
  if (nav.value) observer.observe(nav.value);
  slide();
});
onBeforeUnmount(() => observer?.disconnect());
watch(target, slide, { flush: "post" });
</script>

<template>
  <nav class="vp-nav-links edition-links hide-in-mobile" aria-label="主导航" ref="nav"
    @mouseleave="hovered = -1" @focusout="focused = -1">
    <RouteLink v-for="({text, link}, i) in mainLinks" :key="link" :to="link"
      @mouseenter="hovered = i" @focus="focusLink($event, i)" :class="{ current: current === i }">{{ text }}</RouteLink>
  </nav>
</template>
