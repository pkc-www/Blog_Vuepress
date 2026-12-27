import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";

const chapter = "post/自动控制原理/第3章-控制系统的时域分析.html";
const thermoChapter = "post/热力学与传热学/第1章-基本概念.html";
const annoChapter = "post/电力系统分析/第8讲-实数潮流方程与求解方法.html";
const annoLongChapter = "post/电力系统分析/第10讲-无功功率与电压调节.html";
const annoFixture = readFileSync(resolve("annotations/annotations.json"), "utf8");
const pages = {
  home: "./",
  catalog: "post/",
  reading: chapter,
  pdfs: "notes/pdfs.html",
  ask: "notes/ask.html",
};
const goto = async (page, url) => {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".edition-scheme")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};

test.beforeEach(async ({ page }) => {
  // 保持预览离线可测，阻止主题在测试中请求外部图标和分析脚本。
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
});

for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
  test(`首页封面占满首屏，课程入口可用键盘进入书架 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await goto(page, pages.home);
    const hero = page.locator(".hb-hero");
    const shelf = page.locator("#courses");
    const cue = hero.getByRole("link", { name: "课程笔记" });
    await expect(hero.locator("h1")).toBeInViewport({ ratio: 1 });
    await expect(cue).toBeInViewport({ ratio: 1 });
    expect(Math.abs((await shelf.boundingBox()).y - height)).toBeLessThanOrEqual(1);
    await cue.hover();
    await expect(cue.locator("svg")).toHaveCSS("transform", "none");
    await cue.press("Enter");
    await expect(shelf).toHaveClass(/is-settled/);
    await expect(page.locator("#courses-heading")).toBeInViewport({ ratio: 1 });
  });
}

test("首页书架保留深色切换、工具菜单和最近更新", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await goto(page, pages.home);
  await expect(page.locator(".hb-hero h1")).toHaveAccessibleName("Notes for EE");
  await expect(page.locator(".hb-hero p, .hb-hero blockquote")).toHaveCount(0);
  await expect(page.locator(".hb-recent a")).toHaveCount(6);
  await expect(page.locator(".hb-ledger")).toHaveCount(0);
  const coverStyle = () => page.locator(".hb-hero").evaluate(el => {
    const art = getComputedStyle(el, "::after");
    return [art.filter, art.opacity];
  });
  expect(await coverStyle()).toEqual(["none", "1"]);
  await expect(page.locator(".vp-navbar .slimsearch-key-hints")).toBeVisible();
  const cue = page.locator(".hb-scroll-cue");
  await cue.hover();
  await expect(cue.locator("svg")).not.toHaveCSS("transform", "none");
  await cue.click();
  await expect(page.locator("#courses")).toHaveClass(/is-settled/);
  await expect(page.locator("#sheet-1")).toBeInViewport({ ratio: 1 });

  // 11 张常驻 2D A4 讲义单页，每张仅保留艺术画作与书名，无多余公式/SVG
  const tabs = page.locator(".sp-desk-2d [role='tab']");
  await expect(tabs).toHaveCount(11);
  await expect(page.locator(".sp-desk-2d .cs-sheet img.sp-cover-art")).toHaveCount(11);
  await expect(page.locator(".cs-formula")).toHaveCount(0);
  await expect(page.locator(".cs-svg")).toHaveCount(0);
  await expect(page.locator(".sp-marquee-item.is-active .sp-mq-title")).toHaveText("信号与系统");

  // 悬停静置 A4 纸左侧索引边触发上抽预览，不切走当前选中讲义
  await page.locator("#sheet-5").hover({ position: { x: 28, y: 140 } });
  await expect(page.locator(".sp-slot-2d").nth(5)).toHaveClass(/is-hovered/);
  await expect(page.locator(".sp-marquee-item.is-active .sp-mq-title")).toHaveText("信号与系统");

  // 检查《电磁场》章节编号不重复出现两个 01（导读 + 01 + 02 + 03）
  await page.locator("#sheet-2").click({ position: { x: 28, y: 140 } });
  await expect(page.locator(".sp-dossier-id h3")).toHaveText("电磁场");
  await expect(page.locator(".sp-dossier-chapters .sp-ch-no")).toHaveText(["导读", "01", "02", "03"]);

  // 点击其他 A4 讲义切换选中项
  await page.locator("#sheet-3").click({ position: { x: 28, y: 140 } });
  await expect(page.locator(".sp-marquee-item.is-active .sp-mq-title")).toHaveText("数字电子技术基础");
  await expect(page.locator(".sp-dossier-id h3")).toHaveText("数字电子技术基础");
  await expect(page.locator(".sp-slot-2d").nth(3)).toHaveClass(/is-selected/);

  // 再次点击当前选中的 A4 讲义，打开放大预览浮层并 Esc 关闭
  await page.locator("#sheet-3").click();
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(0);

  // 方向键切到下一门课
  await page.locator("#sheet-3").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".sp-marquee-item.is-active .sp-mq-title")).toHaveText("电机学");

  // 打开全部课程浮层并切换课程
  await page.locator(".sp-catalogue-btn").click();
  await expect(page.locator("#sp-library-overlay")).toBeVisible();
  await page.locator("#sp-library-overlay button", { hasText: "自动控制原理" }).click();
  await expect(page.locator("#sp-library-overlay")).toHaveCount(0);
  await expect(page.locator(".sp-marquee-item.is-active .sp-mq-title")).toHaveText("自动控制原理");

  // 视图记忆：切换紧凑目录刷新后保留
  await page.getByRole("button", { name: "目录", exact: true }).click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".shelf-directory li")).toHaveCount(11);
  await page.getByRole("button", { name: "讲义", exact: true }).click();
  await expect(tabs).toHaveCount(11);

  const covers = tabs.locator("img.sp-cover-art");
  await expect.poll(() => covers.evaluateAll(images => new Set(images
    .filter(img => img.complete && img.naturalWidth > 0)
    .map(img => img.currentSrc)).size)).toBe(11);
  await page.locator(".edition-scheme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await coverStyle()).toEqual(["none", "1"]);
  await page.locator(".tool-trigger").click();
  await expect(page.locator(".tool-links a")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tool-trigger")).toBeFocused();
  await expect(page.locator(".tool-links")).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test("顶部课程名直接打开相应的笔记页 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await goto(page, pages.catalog);
    const links = page.locator(".pi-quick-dir a.pi-qd-item");
    await expect(links).toHaveCount(11);
    const urls = await links.evaluateAll(items => items.map(link => link.href));
    expect(new Set(urls).size).toBe(11);
    expect(urls).toEqual(await page.locator(".pi-slide-title a").evaluateAll(items => items.map(link => link.href)));
    expect(urls.every(url => !new URL(url).hash)).toBe(true);

    const course = width === 390 ? "自动控制原理" : "信号与系统";
    await page.getByRole("button", { name: "信号与控制" }).click();
    await expect(links).toHaveCount(2);
    const link = links.filter({ hasText: course });
    if (width === 1440) {
      await link.hover();
      await expect(link).toHaveCSS("text-decoration-line", "none");
      await expect(link.locator(".pi-qd-bar")).not.toHaveCSS("transform", "none");
    }
    const target = await link.getAttribute("href");
    await link.click();
    await expect(page).toHaveURL(new URL(target, page.url()).href);
    await expect(page.locator(".vp-page-title h1")).toContainText(course);
    await expect(page.locator(".course-plate")).toBeVisible();
    await expect(page.locator(".pi-cinema")).toHaveCount(0);
  });
}

test("手机窄屏的下载和阅读入口同排可点，键盘可直接打开阅读器", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await goto(page, pages.pdfs);
  await expect(page.locator(".vp-navbar .slimsearch-key-hints")).toBeHidden();
  const row = page.locator(".pdf-row").first();
  const save = row.getByRole("link", { name: /^下载 / });
  const open = row.getByRole("link", { name: /^阅读 / });
  await expect(save).toHaveAttribute("download", /\.pdf$/);
  await expect(save.locator(".mark-download")).toBeVisible();
  await expect(open.locator(".mark-forward")).toBeVisible();
  const [a, b] = await Promise.all([save.boundingBox(), open.boundingBox()]);
  expect(Math.min(a.height, b.height)).toBeGreaterThanOrEqual(44);
  expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
  expect(b.x + b.width).toBeLessThanOrEqual(320);
  await save.focus();
  await page.keyboard.press("Tab");
  await expect(open).toBeFocused();
  await expect(open).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.locator(".pdf-reader")).toBeVisible();
});

test("全部笔记保留大幅课程预览、右侧页码、索引与章节搜索", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await goto(page, pages.catalog);

  // 去除傅里叶波小组件与 3D 书组件，全面替换为 2D A4 讲义单页
  await expect(page.locator(".pi-wave")).toHaveCount(0);
  await expect(page.locator(".sp-book-scene")).toHaveCount(0);
  await expect(page.locator(".pi-slide .cs-sheet")).toHaveCount(11);

  // 开篇快速目录 11 门 + 11 屏独立实景展陈
  await expect(page.locator(".pi-qd-item")).toHaveCount(11);
  await expect(page.locator(".pi-slide")).toHaveCount(11);
  await expect(page.locator(".pi-pdfs a")).toHaveCount(6);

  // 滚动切换实景背景（同时验证仅挂载 <= 3 张轻量背景图）与右侧进度轨可点击跳转
  await page.locator(".pi-slide").nth(2).scrollIntoViewIfNeeded();
  await expect(page.locator(".pi-scene-caption")).toContainText("科罗拉多特斯拉高压电弧");
  await expect(page.locator(".pi-slide").nth(2)).toHaveClass(/is-current/);
  const mountedLayers = await page.locator(".pi-backdrop-layer").count();
  expect(mountedLayers).toBeLessThanOrEqual(3);

  // 回归：向下滑过中点触发下一板块后立即反向回滑，上一板块与实景背景必须立刻复原
  const slide2Box = await page.locator(".pi-slide").nth(2).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height };
  });
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), slide2Box.top + slide2Box.height * 0.62);
  await expect(page.locator(".pi-slide").nth(3)).toHaveClass(/is-current/);
  await expect(page.locator(".pi-scene-caption")).toContainText("多晶硅晶圆表面");
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), slide2Box.top + slide2Box.height * 0.18);
  await expect(page.locator(".pi-slide").nth(2)).toHaveClass(/is-current/);
  await expect(page.locator(".pi-scene-caption")).toContainText("科罗拉多特斯拉高压电弧");

  await page.locator(".pi-rail button").nth(9).click();
  await expect(page.locator(".pi-scene-caption")).toContainText("环形激光陀螺仪");

  // 切换紧凑索引模式
  await page.getByRole("button", { name: "索引", exact: true }).click();
  await expect(page.locator(".pi-grid .pi-card")).toHaveCount(11);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  await expect(page.locator(".pi-slide")).toHaveCount(11);

  // 学科筛选与章节搜索
  await page.getByRole("button", { name: "信号与控制" }).click();
  await expect(page.locator(".pi-card")).toHaveCount(2);
  await page.getByLabel("搜索课程或章节").fill("拉普拉斯");
  await expect(page.locator(".pi-chapters a")).toHaveCount(1);
  await expect(page.locator(".pi-chapters a")).toContainText("拉普拉斯变换");
  await page.getByLabel("搜索课程或章节").fill("不存在的课程名称");
  await page.getByRole("button", { name: "清除筛选" }).click();
  await expect(page.locator(".pi-slide")).toHaveCount(11);
});

test("正文章节内嵌交互实验与专注展开保持完好，目录数学标题无重复且双击复制公式", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await goto(page, chapter);

  // 目录数学标题无重复
  await expect(page.locator(".rd-toc a").first()).toBeVisible();
  const titles = await page.locator(".rd-toc a").allTextContents();
  expect(titles.filter((t) => t.includes("180")).length).toBeGreaterThan(0);
  expect(titles.some((t) => /180.*180|\\circ/.test(t))).toBe(false);

  // 正文双击复制原始公式
  const math = page.locator(".katex-display .katex").first();
  const tex = await math.locator("annotation").textContent();
  await math.locator(".katex-html .base").first().dblclick();
  await expect(page.locator(".rd-notice")).toHaveText("已复制 LaTeX");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(tex);

  // 悬停独立公式出现正文外悬浮复制按钮，点击复制且不向正文插入节点
  const mathBlock = page.locator(".katex-display").first();
  await mathBlock.hover();
  const copyBtn = page.locator(".rd-ui .rd-math-copy");
  await expect(copyBtn).toBeVisible();
  await copyBtn.click();
  await expect(copyBtn).toHaveClass(/copied/);
  await expect(page.locator("[vp-content] .rd-math-copy")).toHaveCount(0);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(tex);

  // 章节内嵌实验与专注展开完好
  const lab = page.locator("#ControlSecondOrderLab .rd-lab-dialog");
  await lab.scrollIntoViewIfNeeded();
  const slider = lab.locator("input[type=range]").first();
  await slider.press("ArrowRight");
  const val = await slider.inputValue();
  await lab.locator(".rd-lab-focus").click();
  await expect(page.locator(".rd-lab-dialog:modal")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".rd-lab-dialog:modal")).toHaveCount(0);
  await expect(slider).toHaveValue(val);

  // 折叠左侧栏
  await page.locator(".rd-sb-toggle").click();
  await expect(page.locator(".vp-sidebar")).toBeHidden();
});

test("提示框内公式无黑色背景块、行内短公式无桌面滚动条、PDF 资料库封面卡片与阅读器正常", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await goto(page, thermoChapter);
  if ((await page.locator("html").getAttribute("data-theme")) !== "dark") {
    await page.locator(".edition-scheme").click();
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const mathCheck = await page.evaluate(() => {
    const displays = [...document.querySelectorAll(".hint-container .katex-display")];
    const inlines = [...document.querySelectorAll(".hint-container :not(.katex-display) > .katex")];
    return {
      displayCount: displays.length,
      displayHasBgImage: displays.some((el) => getComputedStyle(el).backgroundImage !== "none"),
      inlineCount: inlines.length,
      inlineHasScrollbar: inlines.some((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "auto"),
    };
  });
  expect(mathCheck.displayCount).toBeGreaterThan(0);
  expect(mathCheck.displayHasBgImage).toBe(false);
  expect(mathCheck.inlineCount).toBeGreaterThan(0);
  expect(mathCheck.inlineHasScrollbar).toBe(false);

  // PDF 资料库页：显示统一排印标题、课程缩略封面与阅读器
  await goto(page, pages.pdfs);
  await expect(page.locator(".pdf-title")).toHaveText("PDF 资料库");
  await expect(page.locator(".pdf-row")).toHaveCount(6);
  await expect(page.locator(".pdf-thumb img.sp-cover-art")).toHaveCount(6);
  const thumbnails = await page.locator(".pdf-thumb").evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON()));
  for (let i = 1; i < thumbnails.length; i++)
    expect(thumbnails[i].top - thumbnails[i - 1].bottom).toBeGreaterThanOrEqual(20);
  const read = page.locator(".pdf-row .pdf-open-btn").first();
  await read.hover();
  await expect(read).toHaveCSS("text-decoration-line", "none");
  await read.click();
  await expect(page.locator(".reader-heading h1")).toBeVisible();
  await expect(page.locator(".pdf-reader")).toBeVisible();
  const readerBox = await page.locator(".pdf-reader").boundingBox();
  expect(readerBox.height).toBeGreaterThanOrEqual(800);

  // 点击「全屏阅读」网页内铺满整个视口，且 Esc 退出并交还焦点
  const expandBtn = page.locator(".pdf-expand-btn");
  await expandBtn.click();
  await expect(page.locator(".pdf-reader.is-expanded")).toBeVisible();
  const fsBox = await page.locator(".pdf-reader.is-expanded").boundingBox();
  expect(fsBox.x).toBeLessThanOrEqual(1);
  expect(fsBox.y).toBeLessThanOrEqual(1);
  expect(fsBox.width).toBeGreaterThanOrEqual(1438);
  expect(fsBox.height).toBeGreaterThanOrEqual(938);
  await page.keyboard.press("Escape");
  await expect(page.locator(".pdf-reader.is-expanded")).toHaveCount(0);
  await expect(expandBtn).toBeFocused();
});

test("宽屏旁注卡片与右侧此页内容目录纵轴精确对齐，不偏移且不撞栏", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.addInitScript((raw) => {
    localStorage.setItem("anno:v1", raw);
  }, annoFixture);
  await goto(page, annoChapter);
  await expect(page.locator(".anno-side").first()).toBeVisible();
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const tocCard = document.querySelector(".rd-toc-card").getBoundingClientRect();
    const tocRail = document.querySelector(".rd-toc").getBoundingClientRect();
    const sides = [...document.querySelectorAll(".anno-side")].filter((el) => getComputedStyle(el).display !== "none");
    const bareDiffs = sides.map((el) => Math.abs(el.getBoundingClientRect().left - tocRail.left));
    const fullCards = sides.filter((el) => !el.classList.contains("bare"));
    const rightDiffs = fullCards.map((el) => Math.abs(el.getBoundingClientRect().right - tocCard.right));
    const minTop = Math.min(...sides.map((el) => el.getBoundingClientRect().top));
    return {
      count: sides.length,
      maxLeftDiff: Math.max(...bareDiffs),
      maxRightDiff: rightDiffs.length ? Math.max(...rightDiffs) : 0,
      gapBelowToc: minTop - tocCard.bottom,
    };
  });

  expect(metrics.count).toBeGreaterThan(0);
  expect(metrics.maxLeftDiff).toBeLessThanOrEqual(2);
  expect(metrics.maxRightDiff).toBeLessThanOrEqual(2);
  expect(metrics.gapBelowToc).toBeGreaterThanOrEqual(12);

  // 表格与独立公式保持固定上限 820px（适度宽于 704px 正文、收起侧栏也不再无限拉宽且不撞旁注）
  const checkBounds = () => page.evaluate(() => {
    const content = document.querySelector("[vp-content]").getBoundingClientRect();
    const blocks = [...document.querySelectorAll("#markdown-content > table, #markdown-content > .katex-block")];
    const tocRail = document.querySelector(".rd-toc").getBoundingClientRect();
    return {
      contentWidth: Math.round(content.width),
      blockCount: blocks.length,
      maxBlockWidth: Math.round(Math.max(0, ...blocks.map((el) => el.getBoundingClientRect().width))),
      maxLeftOverflow: Math.max(0, ...blocks.map((el) => content.left - el.getBoundingClientRect().left)),
      maxRightOverflow: Math.max(0, ...blocks.map((el) => el.getBoundingClientRect().right - content.right)),
      gapToTocRail: Math.round(tocRail.left - content.right),
    };
  });
  const openBounds = await checkBounds();
  expect(openBounds.blockCount).toBeGreaterThan(0);
  expect(openBounds.contentWidth).toBeLessThanOrEqual(821);
  expect(openBounds.maxBlockWidth).toBeLessThanOrEqual(821);
  expect(openBounds.maxLeftOverflow).toBeLessThanOrEqual(1);
  expect(openBounds.maxRightOverflow).toBeLessThanOrEqual(1);
  expect(openBounds.gapToTocRail).toBeGreaterThan(20);

  await page.locator(".rd-sb-toggle").click();
  await expect(page.locator(".vp-sidebar")).toBeHidden();
  await page.waitForTimeout(150);
  const collapsedBounds = await checkBounds();
  expect(collapsedBounds.contentWidth).toBe(openBounds.contentWidth);
  expect(collapsedBounds.maxBlockWidth).toBeLessThanOrEqual(821);
  expect(collapsedBounds.maxLeftOverflow).toBeLessThanOrEqual(1);
  expect(collapsedBounds.maxRightOverflow).toBeLessThanOrEqual(1);
  expect(collapsedBounds.gapToTocRail).toBeGreaterThan(20);
});

test("旁注布局回归：右下角悬浮圆标绝不遮挡批注、左侧色条与连线稳定可见、此页内容紧凑留白充足", async ({ page }) => {
  test.setTimeout(90000);
  // 直接使用仓库内真实的 59 条批注（含第10讲 12 条黄/绿/蓝/粉批注），覆盖暗/亮主题与多视口回归
  await page.addInitScript((raw) => {
    localStorage.setItem("anno:v1", raw);
    localStorage.setItem("anno:owner", "1");
  }, annoFixture);

  const inspectLayout = () => page.evaluate(() => {
    const intersects = (a, b) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const tocCard = document.querySelector(".rd-toc-card")?.getBoundingClientRect();
    const tocNav = document.querySelector(".rd-toc")?.getBoundingClientRect();
    const fab = document.querySelector(".anno-fab")?.getBoundingClientRect() ?? null;
    const btt = document.querySelector(".vp-back-to-top-button")?.getBoundingClientRect() ?? null;
    const sides = [...document.querySelectorAll(".anno-side")].filter((el) => {
      const cs = getComputedStyle(el);
      return cs.display !== "none" && !el.classList.contains("gone") && Number(cs.opacity) > 0.2;
    });
    const cards = sides.map((el) => {
      const r = el.getBoundingClientRect();
      const before = getComputedStyle(el, "::before");
      return {
        cls: el.className,
        rect: r.toJSON(),
        beforeWidth: parseFloat(before.width) || 0,
        beforeBg: before.backgroundColor,
      };
    });
    const overlaps = [];
    for (const c of cards) {
      if (fab && intersects(c.rect, fab)) overlaps.push({ btn: "fab", card: c.cls, cardRight: c.rect.right, btnLeft: fab.left });
      if (btt && intersects(c.rect, btt)) overlaps.push({ btn: "btt", card: c.cls, cardRight: c.rect.right, btnLeft: btt.left });
    }
    const svg = document.querySelector(".anno-links");
    const svgStyle = svg ? getComputedStyle(svg) : null;
    const svgRect = svg?.getBoundingClientRect() ?? null;
    const paths = svg
      ? [...svg.querySelectorAll("g")].map((g) => {
          const p = g.querySelector("path");
          const c = g.querySelector("circle");
          const pb = p?.getBoundingClientRect();
          return {
            cls: g.getAttribute("class") || "",
            opacity: parseFloat(getComputedStyle(g).opacity) || 0,
            d: p?.getAttribute("d") || "",
            width: pb?.width ?? 0,
            height: pb?.height ?? 0,
            cx: Number(c?.getAttribute("cx") ?? 0),
            cy: Number(c?.getAttribute("cy") ?? 0),
          };
        })
      : [];
    const inViewportCards = cards.filter((c) => c.rect.bottom > 64 && c.rect.top < window.innerHeight);
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
      tocBottom: tocCard?.bottom ?? 0,
      tocNavHeight: tocNav?.height ?? 0,
      headroomForAnnos: tocCard ? window.innerHeight - tocCard.bottom : 0,
      minCardTop: inViewportCards.length ? Math.min(...inViewportCards.map((c) => c.rect.top)) : 0,
      fab: fab?.toJSON() ?? null,
      btt: btt?.toJSON() ?? null,
      cards,
      inViewportCount: inViewportCards.length,
      overlaps,
      svgPosition: svgStyle?.position ?? null,
      svgHeight: svgRect?.height ?? 0,
      paths,
    };
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await goto(page, annoLongChapter);
  await expect(page.locator(".anno-side").first()).toBeVisible();
  await page.waitForTimeout(300);

  // 1. 验证「此页内容」在有批注时显著缩短，为旁注卡片留出充裕竖向空间
  const topMetrics = await inspectLayout();
  expect(topMetrics.tocNavHeight).toBeLessThanOrEqual(220);
  expect(topMetrics.headroomForAnnos).toBeGreaterThanOrEqual(520);

  // 2. 滚到正文中部（确保返回顶部按钮与批注悬浮按钮同时可见），激活绿色卡片并验证暗/亮主题与多视口宽度
  for (const theme of ["dark", "light"]) {
    if ((await page.locator("html").getAttribute("data-theme")) !== theme) {
      await page.locator(".edition-scheme").click();
    }
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    for (const vp of [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
      { width: 1600, height: 960 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.evaluate(() => {
        document.querySelector('[data-anno-id="mxy4ablgxtm9"]')?.scrollIntoView({ block: "center", behavior: "instant" });
      });
      await page.waitForTimeout(350);
      await page.locator(".anno-side.anno-c-green", { hasText: "由于高压线路通常" }).click();
      await page.waitForTimeout(350);

      const m = await inspectLayout();
      // 两个右下角圆形悬浮按钮都可见且与任何旁注卡片零重叠
      expect(m.fab, `${theme} ${vp.width} fab visible`).not.toBeNull();
      expect(m.btt, `${theme} ${vp.width} back-to-top visible`).not.toBeNull();
      expect(m.overlaps, `${theme} ${vp.width} zero overlap`).toEqual([]);
      // 两个圆形按钮同轴对齐且位于卡片右缘之外
      expect(Math.abs((m.fab.left + m.fab.right) / 2 - (m.btt.left + m.btt.right) / 2)).toBeLessThanOrEqual(2);
      const maxCardRight = Math.max(...m.cards.map((c) => c.rect.right));
      expect(m.fab.left - maxCardRight, `${theme} ${vp.width} fab clear of cards`).toBeGreaterThanOrEqual(10);
      expect(m.btt.left - maxCardRight, `${theme} ${vp.width} btt clear of cards`).toBeGreaterThanOrEqual(10);

      // 每张可见卡片左侧色条（::before）完整渲染且具备非零实色宽度
      expect(m.inViewportCount).toBeGreaterThanOrEqual(2);
      for (const c of m.cards) {
        expect(c.beforeWidth, `${theme} ${vp.width} left accent bar`).toBeGreaterThanOrEqual(2.5);
        expect(c.beforeBg).not.toBe("rgba(0, 0, 0, 0)");
      }

      // 左侧连线 SVG 使用视口级 fixed 尺寸（绝不膨胀到整页 18000px 触发 GPU 裁切）且所有可见批注均有清晰连线
      expect(m.svgPosition).toBe("fixed");
      expect(m.svgHeight).toBeLessThanOrEqual(vp.height + 2);
      expect(m.paths.length).toBeGreaterThanOrEqual(m.inViewportCount);
      for (const p of m.paths) {
        expect(p.d).toMatch(/^M[\d.-]+,[\d.-]+ C/);
        expect(p.width).toBeGreaterThan(8);
        expect(p.opacity).toBeGreaterThanOrEqual(0.28);
      }
      const activeLink = m.paths.find((p) => p.cls.includes("active"));
      expect(activeLink, `${theme} ${vp.width} active green connector`).toBeDefined();
      expect(activeLink.opacity).toBeGreaterThanOrEqual(0.9);

      // 目录紧凑，旁注卡片紧跟其下方获得宽敞空间
      expect(m.tocNavHeight).toBeLessThanOrEqual(220);
      expect(m.minCardTop - m.tocBottom).toBeGreaterThanOrEqual(12);
    }
  }

  // 3. 验证滚动到页面底部与跨章节 SPA 切换后连线与左侧色条仍稳定渲染
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await page.waitForTimeout(300);
  const bottomMetrics = await inspectLayout();
  expect(bottomMetrics.overlaps).toEqual([]);

  await page.locator(".vp-sidebar a", { hasText: "第8讲" }).click();
  await expect(page.locator(".vp-page-title h1")).toContainText("第8讲", { timeout: 5000 });
  const targetMark = page.locator('[vp-content] [data-anno-id="mxakxof33npo"]').first();
  await expect(targetMark).toBeVisible();
  // 路由完成回顶后再定位批注，避免回顶打断测试的滚动。
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(8);
  await page.evaluate(() => document.fonts.ready);
  await targetMark.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(targetMark).toBeInViewport();
  await expect(page.locator(".anno-links g path").first()).toBeAttached();
  const spaMetrics = await inspectLayout();
  expect(spaMetrics.svgPosition).toBe("fixed");
  expect(spaMetrics.paths.length).toBeGreaterThan(0);
  expect(spaMetrics.overlaps).toEqual([]);
});

test("旁注远距连线回归：第10讲第1节被高卡片或此页内容挤远的卡片连线不与 Font Awesome 冲突且像素真实可见", async ({ page }) => {
  test.setTimeout(60000);
  await page.addInitScript((raw) => {
    localStorage.setItem("anno:v1", raw);
    localStorage.setItem("anno:owner", "1");
    // 模拟主题在线加载的 Font Awesome 6 SVG+JS 监听：一旦任意非 .vp-icon 节点带裸类名 .far/.fas/.fab 等即清空其子节点
    const faRe = /(?:^|\s)(?:fa|fas|far|fal|fat|fad|fab)(?:\s|$)/;
    const hijack = (root) => {
      if (!(root instanceof Element)) return;
      const list = [root, ...root.querySelectorAll("*")];
      for (const el of list) {
        if (el.classList.contains("vp-icon")) continue;
        const cls = el.getAttribute("class") || "";
        if (faRe.test(cls)) {
          el.setAttribute("data-fa-i2svg", "");
          el.innerHTML = "<svg data-prefix=\"far\" data-icon=\"null\"><undefined></undefined></svg>";
        }
      }
    };
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") hijack(r.target);
        for (const n of r.addedNodes) hijack(n);
      }
    }).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }, annoFixture);

  await page.setViewportSize({ width: 1500, height: 920 });
  await goto(page, annoLongChapter);
  await expect(page.locator(".anno-side").first()).toBeVisible();
  if ((await page.locator("html").getAttribute("data-theme")) !== "dark") {
    await page.locator(".edition-scheme").click();
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // 滚到第10讲第1节（Card 1 高卡片 + 被挤远 350px+ 的 Card 2「恒功率」）
  await page.evaluate(() => {
    document.querySelector('[data-anno-id="mxwpg8il22r0"]')?.scrollIntoView({ block: "center", behavior: "instant" });
    window.scrollBy(0, 120);
  });
  await page.waitForTimeout(450);

  const checkSection1 = async (label) => {
    const data = await page.evaluate(() => {
      const svg = document.querySelector(".anno-links");
      const faTrigger = /(?:^|\s)(?:fa|fas|far|fal|fat|fad|fab)(?:\s|$)/;
      const badFaClasses = [...document.querySelectorAll(".anno-ui, .anno-ui *")]
        .filter((el) => faTrigger.test(el.getAttribute("class") || ""))
        .map((el) => `${el.tagName}.${el.getAttribute("class")}`);
      const gs = svg ? [...svg.querySelectorAll("g")].map((g) => {
        const p = g.querySelector("path");
        const c = g.querySelector("circle");
        const pb = p?.getBoundingClientRect();
        return {
          cls: g.getAttribute("class") || "",
          hijacked: g.hasAttribute("data-fa-i2svg") || Boolean(g.querySelector("undefined")),
          opacity: parseFloat(getComputedStyle(g).opacity) || 0,
          hasPath: Boolean(p && p.getAttribute("d")),
          hasCircle: Boolean(c),
          pathBox: pb ? { x: pb.x, y: pb.y, width: pb.width, height: pb.height } : null,
        };
      }) : [];
      return { badFaClasses, gs };
    });

    expect(data.badFaClasses, `${label}: zero FontAwesome prefix classes in .anno-ui`).toEqual([]);
    expect(data.gs.length, `${label}: both Card 1 and Card 2 links present`).toBeGreaterThanOrEqual(2);
    for (const g of data.gs) {
      expect(g.hijacked, `${label}: link not hijacked by FA`).toBe(false);
      expect(g.hasPath, `${label}: path exists`).toBe(true);
      expect(g.hasCircle, `${label}: circle dot exists`).toBe(true);
      expect(g.opacity, `${label}: clear visibility`).toBeGreaterThanOrEqual(0.32);
    }

    // 确认远距曲线（Card 2，高度 > 200px）存在，并在真实渲染帧缓冲中验证非背景亮色像素
    const distant = data.gs.find((g) => g.cls.includes("anno-link-far") && g.pathBox && g.pathBox.height > 200);
    expect(distant, `${label}: distant connector for Card 2 exists`).toBeDefined();

    // 对 Card 2 曲线中部区域截屏，校验真实渲染像素（非纯黑背景）
    const clip = {
      x: Math.max(0, Math.floor(distant.pathBox.x - 4)),
      y: Math.max(0, Math.floor(distant.pathBox.y + 40)),
      width: Math.max(20, Math.ceil(distant.pathBox.width + 8)),
      height: Math.max(40, Math.floor(distant.pathBox.height - 80)),
    };
    const pngBuf = await page.screenshot({ clip });
    const pixelCount = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, img.width, img.height);
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) {
        // 深色背景约 (18,18,16)，黄色远距连线在 opacity>=0.36 下 R-B 与亮度差显著 > 35
        if (data[i] - data[i + 2] > 30 && data[i] > 55) bright++;
      }
      return bright;
    }, pngBuf.toString("base64"));
    expect(pixelCount, `${label}: Card 2 distant curve has real rendered yellow pixels`).toBeGreaterThan(80);
  };

  // 场景 A：此页内容展开（挤推卡片）
  await checkSection1("TOC expanded");

  // 场景 B：收起此页内容（与用户反馈截图完全一致的场景）
  await page.locator(".rd-toc-head").click();
  await page.waitForTimeout(550);
  await checkSection1("TOC collapsed");
});

for (const width of [1363, 1440, 390]) {
  test("多栏与窄屏零溢出 " + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
    for (const [key, path] of Object.entries(pages)) {
      await goto(page, path);
      if (key === "reading") await expect(page.locator(".rd-toc-head")).toBeVisible();
      for (const theme of ["light", "dark"]) {
        if ((await page.locator("html").getAttribute("data-theme")) !== theme) {
          await page.locator(".edition-scheme").click();
        }
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect.soft(overflow, key + " " + theme).toBeLessThanOrEqual(1);
      }
    }
  });
}
