import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { labs, labsForChapter, labsForCourse, labSearchTerms } from "../src/.vuepress/components/lab-catalog.mjs";

test("lab links cover the actual Markdown embeds, including both bridge rectifier configurations", () => {
  const links = [];
  for (const path of readdirSync("src/post", { recursive: true })) {
    if (!path.endsWith(".md")) continue;
    const source = readFileSync(`src/post/${path}`, "utf8");
    for (const [, component] of source.matchAll(/^<([A-Z]\w+Lab)\b/gm)) {
      links.push(`/post/${path.replaceAll("\\", "/").slice(0, -3)}.html#${component}`);
    }
  }
  assert.deepEqual(labs.flatMap((lab) => lab.chapters.map(({ href }) => href)).sort(), links.sort());
  assert.equal(new Set(labs.map((lab) => lab.component)).size, labs.length);
});

test("course and chapter lookups accept VuePress encoded and decoded paths without double-counting", () => {
  for (const encode of [encodeURI, String]) {
    assert.equal(labsForCourse(encode("/post/电力电子基础/")).length, 3);
    assert.equal(labsForCourse(encode("/post/电力电子进阶/")).length, 0);
    assert.deepEqual(labsForChapter(encode("/post/自动控制原理/第3章-控制系统的时域分析.html"))
      .map(({ component }) => component), ["ControlSecondOrderLab", "ControlRootLocusLab"]);
  }
});

test("search includes the standalone Chinese keyword and every lab title and parameter", () => {
  const terms = new Set(labSearchTerms);
  assert.ok(terms.has("实验室"));
  for (const { title, parameters } of labs) {
    assert.ok(terms.has(title));
    assert.ok(parameters.every((parameter) => terms.has(parameter)));
  }
});
