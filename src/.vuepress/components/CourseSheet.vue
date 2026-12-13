<script setup lang="ts">
import { computed } from "vue";
import { withBase } from "vuepress/client";
import { getCourseEdition } from "./course-editions.mjs";

const props = withDefaults(defineProps<{
  title: string;
  size?: "deck" | "spread" | "lightbox";
  state?: "active" | "resting" | "standalone";
}>(), {
  size: "spread",
  state: "standalone",
});

const edition = computed(() => getCourseEdition(props.title));
const coverUrl = computed(() => withBase(edition.value.cover));
const showStack = computed(() => props.state === "active" || props.state === "standalone");

const sheetStyle = computed(() => ({
  "--cs-cloth": edition.value.cloth,
  "--cs-foil": edition.value.foil,
}));
</script>

<template>
  <div
    class="cs-sheet"
    :class="[`is-${size}`, `is-${state}`, { 'is-light-foil': edition.lightFoil }]"
    :style="sheetStyle"
  >
    <!-- 选中与独立展示态：纯 2D 底层叠纸边缘，克制呈现纸页质感而无任何伪 3D 塑料感 -->
    <span v-if="showStack" class="cs-stack cs-stack-2" aria-hidden="true"></span>
    <span v-if="showStack" class="cs-stack cs-stack-1" aria-hidden="true"></span>

    <div class="cs-paper">
      <!-- 完整艺术版画（包裹在 cs-art-wrap 内，确保静置降饱和不影响深色模式图片保护规则） -->
      <div class="cs-art-wrap" aria-hidden="true">
        <img
          class="sp-cover-art"
          :src="coverUrl"
          alt=""
          no-view
          :loading="size === 'spread' ? 'lazy' : 'eager'"
          decoding="async"
          draggable="false"
        />
      </div>

      <!-- 静置纸页柔和雾面层（让未选中纸页退入背景，凸显主角） -->
      <span v-if="size === 'deck'" class="cs-rest-veil" aria-hidden="true"></span>

      <!-- 静置态左侧极简竖排书名条（仅留课程名，无多余编号或标签） -->
      <div v-if="size === 'deck'" class="cs-margin" aria-hidden="true">
        <span class="cs-mg-title" :class="{ 'is-long': title.length >= 8 }">{{ title }}</span>
      </div>

      <!-- 主页面：极致克制，只保留课程名与画面本身 -->
      <div class="cs-title-stage">
        <span class="cs-title" :class="{ compact: title.length >= 7 }">{{ title }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cs-sheet {
  --sheet-w: 248px;
  --sheet-h: 350px;
  position: relative;
  width: var(--sheet-w);
  height: var(--sheet-h);
  user-select: none;
  text-align: left;
}

.cs-sheet.is-deck {
  --sheet-w: 228px;
  --sheet-h: 322px;
}

.cs-sheet.is-spread {
  --sheet-w: 256px;
  --sheet-h: 362px;
}

.cs-sheet.is-lightbox {
  --sheet-w: min(344px, 72vw, 45dvh);
  --sheet-h: calc(var(--sheet-w) * 1.4123);
  flex: none;
}

/* 底层 2 张极薄纸页（纯 2D 纸叠厚度感） */
.cs-stack {
  position: absolute;
  inset: 0;
  border-radius: 2px;
  border: 1px solid var(--sheet-border);
  pointer-events: none;
  transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease;
}

.cs-stack-1 {
  background: var(--sheet-stack-1);
  transform: translate(5px, 5px) rotate(0.6deg);
  z-index: 0;
}

.cs-stack-2 {
  background: var(--sheet-stack-2);
  transform: translate(10px, 9px) rotate(-0.45deg);
  z-index: -1;
}

.cs-sheet.is-spread:hover .cs-stack-1 {
  transform: translate(7px, 7px) rotate(1deg);
}

.cs-sheet.is-spread:hover .cs-stack-2 {
  transform: translate(13px, 11px) rotate(-0.8deg);
}

/* 主 2D A4 平面纸页（干净锐利 2px 裁切角，无任何塑料高光或 3D 棱边） */
.cs-paper {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  border-radius: 2px;
  background-color: var(--cs-cloth);
  border: 1px solid rgb(255 255 255 / 16%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 16%),
    inset 0 -1px 0 rgb(0 0 0 / 22%),
    var(--sheet-shadow-active);
  overflow: hidden;
  transition: box-shadow 360ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 260ms ease;
}

.cs-sheet.is-light-foil .cs-paper {
  border-color: rgb(28 24 16 / 18%);
}

.cs-sheet.is-spread:hover .cs-paper {
  transform: translateY(-4px);
}

/* 静置态：平面微沉 + 温和降饱和，与高饱和选中页形成清晰层次 */
.cs-sheet.is-resting .cs-paper {
  border-color: rgb(20 20 18 / 18%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 8%),
    var(--sheet-shadow-rest);
}

.cs-art-wrap {
  position: absolute;
  inset: 0;
  transition: filter 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease;
}

.cs-sheet.is-resting .cs-art-wrap {
  filter: saturate(0.42) brightness(0.86) contrast(0.92);
}

.cs-art-wrap .sp-cover-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center bottom;
  display: block;
  pointer-events: none;
}

/* 静置态柔和压暗/柔化遮罩，强化与当前主角纸页的明暗对比 */
.cs-rest-veil {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: var(--sheet-rest-veil);
  opacity: 0;
  pointer-events: none;
  transition: opacity 300ms ease;
}

.cs-sheet.is-resting .cs-rest-veil {
  opacity: 1;
}

/* 静置态左侧 68px 极简竖排书名条（直接呈现课程名，干净利落无重叠） */
.cs-margin {
  position: absolute;
  inset: 0 auto 0 0;
  width: 68px;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 0;
  background: linear-gradient(90deg, color-mix(in srgb, var(--cs-cloth) 92%, #181816) 0%, color-mix(in srgb, var(--cs-cloth) 86%, #181816) 86%, transparent 100%);
  border-right: 1px solid rgb(255 255 255 / 10%);
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease;
}

.cs-sheet.is-light-foil .cs-margin {
  background: linear-gradient(90deg, color-mix(in srgb, var(--cs-cloth) 90%, #d8ceb4) 0%, color-mix(in srgb, var(--cs-cloth) 84%, #d8ceb4) 86%, transparent 100%);
  border-right-color: rgb(28 24 16 / 14%);
}

.cs-sheet.is-resting .cs-margin {
  opacity: 1;
  filter: saturate(0.46) brightness(0.88);
}

.cs-mg-title {
  writing-mode: vertical-rl;
  white-space: nowrap;
  font: 600 15.5px/1.2 var(--font-reading);
  letter-spacing: 0.16em;
  color: var(--cs-foil);
  opacity: 0.86;
}

.cs-mg-title.is-long {
  font-size: 14px;
  letter-spacing: 0.08em;
}

/* 主标题区：静置于画面上方留白处，只保留课程名本身 */
.cs-title-stage {
  position: relative;
  z-index: 3;
  padding: 26px 22px 0;
  transition: opacity 260ms ease;
}

.cs-sheet.is-spread .cs-title-stage {
  padding: 30px 24px 0;
}

.cs-sheet.is-lightbox .cs-title-stage {
  padding: calc(var(--sheet-w) * .114) calc(var(--sheet-w) * .096) 0;
}

.cs-sheet.is-resting .cs-title-stage {
  opacity: 0;
}

.cs-title {
  display: block;
  font: 700 24px/1.22 var(--font-display);
  letter-spacing: 0.05em;
  color: var(--cs-foil);
  text-shadow: 0 1px 6px rgb(0 0 0 / 18%);
}

.cs-sheet.is-light-foil .cs-title {
  text-shadow: none;
}

.cs-title.compact {
  font-size: 20px;
  letter-spacing: 0.03em;
}

.cs-sheet.is-spread .cs-title { font-size: 27px; }
.cs-sheet.is-spread .cs-title.compact { font-size: 22px; }
.cs-sheet.is-lightbox .cs-title { font-size: calc(var(--sheet-w) * .105); }
.cs-sheet.is-lightbox .cs-title.compact { font-size: calc(var(--sheet-w) * .087); }

@media (prefers-reduced-motion: reduce) {
  .cs-paper,
  .cs-stack,
  .cs-art-wrap,
  .cs-rest-veil,
  .cs-margin,
  .cs-title-stage {
    transition: none;
  }
}
</style>
