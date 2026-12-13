<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouteLink, useFrontmatter, withBase } from "vuepress/client";
import { Blog } from "vuepress-theme-hope/blog";
import courses from "@temp/post-index.js";
import pdfs from "@temp/pdf-library.js";
import { getCourseEdition } from "../components/course-editions.mjs";
import CourseShelf from "../components/CourseShelf.vue";
import ActionMark from "../components/ActionMark.vue";

const frontmatter = useFrontmatter<Record<string, string>>();
const title = computed(() => frontmatter.value.heroText?.split(/\s+/));
const quote = computed(() => frontmatter.value.tagline?.split(/\s*——\s*/));

const totals = courses.reduce((sum, course) => ({
  chapters: sum.chapters + course.chapters.length,
  words: sum.words + course.words,
}), { chapters: 0, words: 0 });

const ledger = [
  { label: "课程", value: String(courses.length).padStart(2, "0"), unit: "门专业课" },
  { label: "笔记", value: String(totals.chapters), unit: "篇讲义" },
  { label: "总字数", value: (totals.words / 10000).toFixed(1), unit: "万字" },
  { label: "手写资料", value: String(pdfs.length).padStart(2, "0"), unit: "册 PDF" },
];

const recent = courses
  .flatMap((course) =>
    course.chapters.map((chapter) => ({
      ...chapter,
      course: course.title,
      cloth: getCourseEdition(course.title).cloth,
    })),
  )
  .filter((chapter) => chapter.date)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 6);

function scrollToCourses() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("courses")?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
}

// 仅在首次访问且位于页面顶部时播放克制的 Hero 入场编排，返回首页不重复播放
const heroReveal = ref(false);
let revealTimer: number | null = null;

onMounted(() => {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let seen = false;
  try { seen = sessionStorage.getItem("avalanche:hero-seen") === "1"; } catch { /* 忽略隐私模式 */ }
  if (!reduced && !seen && window.scrollY < 40) {
    heroReveal.value = true;
    try { sessionStorage.setItem("avalanche:hero-seen", "1"); } catch { /* 仅本次有效 */ }
    revealTimer = window.setTimeout(() => {
      heroReveal.value = false;
      revealTimer = null;
    }, 920);
  }
});

onBeforeUnmount(() => {
  if (revealTimer) window.clearTimeout(revealTimer);
});
</script>

<template>
  <Blog v-if="!frontmatter.home" />
  <Blog v-else>
    <template #navScreenBottom><span /></template>
    <main id="main-content" class="edition-home">
      <!-- 首屏整屏封面：进入站点即完整呈现原封面，向下滚动进入 A4 讲义队列 -->
      <section class="hb-hero" :class="{ 'is-hero-reveal': heroReveal }" aria-labelledby="hero-title">
        <div
          class="edition-art"
          aria-hidden="true"
          :style="{
            '--drawing': 'url(' + withBase(frontmatter.bgImage) + ')',
            '--night': 'url(' + withBase(frontmatter.bgImageDark) + ')',
          }"
        ></div>

        <div class="hb-wrap hb-hero-inner">
          <div class="hb-eyebrow">
            <img :src="withBase(frontmatter.heroImage)" width="38" height="38" alt="Avalanche" />
            <span>THU · DEE <i></i> Electrical Engineering</span>
          </div>

          <h1 id="hero-title" class="hb-title" lang="en" :aria-label="frontmatter.heroText">
            <span>{{ title[0] }}</span>
            <span><em>{{ title[1] }}</em> {{ title[2] }}</span>
          </h1>

          <blockquote class="hb-quote">
            <p>{{ quote[0] }}</p>
            <cite lang="en">{{ quote[1] }}</cite>
          </blockquote>

          <div class="hb-actions">
            <RouteLink to="/post/" class="hb-primary action-primary">
              浏览全部笔记
              <ActionMark kind="forward" />
            </RouteLink>
            <RouteLink to="/notes/pdfs.html" class="hb-secondary action-text">
              手写 PDF 资料
              <ActionMark kind="external" />
            </RouteLink>
          </div>
        </div>

        <div class="hb-ledger-bar">
          <div class="hb-wrap hb-ledger-wrap">
            <dl class="hb-ledger">
              <div v-for="item in ledger" :key="item.label" class="hb-ledger-cell">
                <dt>{{ item.label }}</dt>
                <dd>
                  <strong>{{ item.value }}</strong>
                  <span>{{ item.unit }}</span>
                </dd>
              </div>
            </dl>
            <button type="button" class="hb-scroll-cue" @click="scrollToCourses">
              <span>课程讲义</span>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4" /></svg>
            </button>
          </div>
        </div>
      </section>

      <!-- 01 · 全宽 2D A4 讲义队列（滚入顺序流式展开 + 高对比悬停/选页） -->
      <CourseShelf />

      <!-- 02 · 最近更新 -->
      <div class="hb-wrap">
        <section id="latest" class="hb-section" aria-labelledby="recent-heading">
          <header class="hb-section-head">
            <h2 id="recent-heading"><span>02</span>最近更新</h2>
            <RouteLink class="hb-more action-text" to="/post/">全部 {{ totals.chapters }} 篇笔记 <ActionMark kind="external" /></RouteLink>
          </header>

          <ul class="hb-recent">
            <li v-for="item in recent" :key="item.path">
              <RouteLink :to="item.path">
                <time :datetime="item.date">{{ item.date }}</time>
                <strong>{{ item.title }}</strong>
                <span class="hb-course-meta">
                  <i class="hb-cloth-dot" :style="{ background: item.cloth }" aria-hidden="true"></i>
                  {{ item.course }}
                </span>
                <span aria-hidden="true" class="hb-arrow">↗</span>
              </RouteLink>
            </li>
          </ul>
        </section>

        <!-- 简洁页脚 -->
        <footer class="hb-colophon">
          <div class="hb-colophon-brand">
            <strong>Avalanche’s Blog</strong>
            <span>Avalanche · 清华大学电机系</span>
          </div>
          <nav aria-label="站点导航">
            <RouteLink to="/post/">博文大全</RouteLink>
            <RouteLink to="/notes/pdfs.html">资料库</RouteLink>
            <RouteLink to="/notes/ask.html">知识助手</RouteLink>
            <RouteLink to="/review/">批注复习</RouteLink>
            <RouteLink to="/notes/editor.html">笔记编辑</RouteLink>
            <a href="https://github.com/pkc-www" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
          </nav>
        </footer>
      </div>
    </main>
  </Blog>
</template>
