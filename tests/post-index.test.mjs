import assert from "node:assert/strict";
import test from "node:test";
import { BLURBS, splitTitle } from "../src/.vuepress/plugins/post-index.ts";

test("splitTitle parses standard numbered lectures, chapters, and bilingual titles", () => {
  assert.deepEqual(splitTitle("第2章 连续时间系统的时域分析"), {
    no: "2",
    name: "连续时间系统的时域分析",
  });
  assert.deepEqual(splitTitle("第3-4讲 稳态模型"), {
    no: "3-4",
    name: "稳态模型",
  });
  assert.deepEqual(splitTitle("第10讲 无功功率与电压调节"), {
    no: "10",
    name: "无功功率与电压调节",
  });
  assert.deepEqual(splitTitle("第2章 变压器 Transformers"), {
    no: "2",
    name: "变压器",
  });
  assert.deepEqual(splitTitle("电磁场导读"), {
    no: null,
    name: "电磁场导读",
  });
});

test("splitTitle parses transient power-system lectures (暂态01–暂态06) without falling back to 导读", () => {
  assert.deepEqual(splitTitle("暂态01 电力系统暂态基础与同步发电机电磁暂态"), {
    no: "暂态01",
    name: "电力系统暂态基础与同步发电机电磁暂态",
  });
  assert.deepEqual(splitTitle("暂态04 对称分量法、序网与单相接地短路"), {
    no: "暂态04",
    name: "对称分量法、序网与单相接地短路",
  });
  assert.deepEqual(splitTitle("暂态06 静态稳定分析 Static Stability"), {
    no: "暂态06",
    name: "静态稳定分析",
  });
  assert.deepEqual(splitTitle("暂态2 同步发电机突然三相短路"), {
    no: "暂态02",
    name: "同步发电机突然三相短路",
  });
});

test("BLURBS for 电力系统分析 covers steady-state, transient, fault, and stability topics", () => {
  const blurb = BLURBS["电力系统分析"];
  assert.ok(blurb.includes("稳态"));
  assert.ok(blurb.includes("暂态"));
  assert.ok(/短路|故障/.test(blurb));
  assert.ok(blurb.includes("稳定"));
});
