<script setup lang="ts">
import { computed } from "vue";
import { RouteLink, useFrontmatter, withBase } from "vuepress/client";
import { Blog } from "vuepress-theme-hope/blog";
import courses from "@temp/post-index.js";
import CourseShelf from "../components/CourseShelf.vue";

const frontmatter = useFrontmatter<Record<string, string>>();
const title = computed(() => frontmatter.value.heroText?.split(/\s+/));
const recent = courses
  .flatMap(course => course.chapters.map(chapter => ({ ...chapter, course: course.title })))
  .filter(chapter => chapter.date)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 6);
</script>

<template>
  <Blog v-if="!frontmatter.home" />
  <Blog v-else>
    <template #navScreenBottom><span /></template>
    <main id="main-content" class="edition-home">
      <header class="hb-hero" :style="{
        '--drawing': 'url(' + withBase(frontmatter.bgImage) + ')',
        '--night': 'url(' + withBase(frontmatter.bgImageDark) + ')',
      }">
        <h1 lang="en" :aria-label="frontmatter.heroText">
          <span>{{ title[0] }}</span>
          <span><em>{{ title[1] }}</em> {{ title[2] }}</span>
        </h1>
        <a class="hb-scroll-cue" href="#courses">
          <svg viewBox="0 0 16 28" aria-hidden="true"><path d="M8 1v25M2 20l6 6 6-6" /></svg>
          课程笔记
        </a>
      </header>

      <CourseShelf />

      <section v-if="recent.length" id="latest" aria-labelledby="recent-heading">
        <header class="hb-section-head">
          <h2 id="recent-heading"><span>02</span> 最近更新</h2>
          <RouteLink to="/post/">全部笔记 <span aria-hidden="true">→</span></RouteLink>
        </header>
        <ul class="hb-recent">
          <li v-for="item in recent" :key="item.path">
            <RouteLink :to="item.path">
              <time :datetime="item.date" :title="item.date">{{ item.date.slice(5).replace("-", ".") }}</time>
              <span>{{ item.title }}</span>
              <small>{{ item.course }}</small>
            </RouteLink>
          </li>
        </ul>
      </section>

      <footer class="hb-colophon">
        <span>Avalanche · 清华大学电机系</span>
        <nav aria-label="站点导航">
          <RouteLink to="/notes/pdfs.html">手写 PDF</RouteLink>
          <RouteLink to="/review/">批注复习</RouteLink>
          <a href="https://github.com/pkc-www" target="_blank" rel="noopener noreferrer">GitHub</a>
        </nav>
      </footer>
    </main>
  </Blog>
</template>
