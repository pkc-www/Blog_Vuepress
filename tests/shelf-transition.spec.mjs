import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
});

async function visitShelf(page, trigger, width = 1280) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".edition-scheme")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await trigger.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(page.locator("#courses")).toHaveClass(/is-settled/);
  await expect(trigger).toBeInViewport();
  return page.evaluate(() => window.scrollY);
}

async function openPreview(page, trigger) {
  await trigger.click();
  const dialog = page.locator("dialog.sp-lightbox[open]");
  await expect(dialog).toHaveClass(/is-ready/);
  await expect(dialog.locator("h3")).toHaveText("信号与系统");
  await expect(dialog.locator(".sp-lb-stage .cs-sheet")).toBeVisible();
}

async function expectRestored(page, trigger, scrollY) {
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(0);
  await expect(page.locator(".sp-stage")).not.toHaveClass(/is-inspecting/);
  await expect(page.locator(".sp-flying:visible")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), scrollY)).toBeLessThanOrEqual(1);
}

test("桌面封面的展开轨迹从书架出发，准确落到预览中的封面", async ({ page }) => {
  const cover = page.locator("#sheet-1");
  await visitShelf(page, cover);
  // 在页面帧内同步采样两个端点，避免测试进程与真实动画计时竞争。
  const trace = await cover.evaluateHandle((trigger) => {
    const bounds = (el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height];
    };
    const sample = {};
    trigger.addEventListener("click", () => {
      sample.source = bounds(trigger.querySelector(".cs-sheet"));
      requestAnimationFrame(function measure() {
        const flying = document.querySelector("dialog[open] .sp-flying");
        const motion = flying?.getAnimations().find((a) => a.effect.getKeyframes().some((k) => k.transform));
        if (!motion) {
          if (document.querySelector("dialog[open]:not(.is-ready)")) requestAnimationFrame(measure);
          return;
        }
        const time = motion.currentTime;
        motion.currentTime = 0;
        sample.start = bounds(flying);
        motion.currentTime = motion.effect.getComputedTiming().endTime - .01;
        sample.end = bounds(flying);
        motion.currentTime = time;
      });
    }, { capture: true, once: true });
    return sample;
  });
  await openPreview(page, cover);
  const { source, start, end } = await trace.jsonValue();
  await trace.dispose();
  const target = await page.locator(".sp-lb-stage .cs-sheet").boundingBox();
  expect(start).toBeDefined();
  const delta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  expect(delta(start, source)).toBeLessThanOrEqual(10);
  expect(delta(end, [target.x, target.y, target.width, target.height])).toBeLessThanOrEqual(3);
  expect(end[2]).toBeGreaterThan(start[2]);
});

test("当前封面可在展开途中按 Esc 收回，随后仍能完整展开和收回", async ({ page }) => {
  const cover = page.locator("#sheet-1");
  const y = await visitShelf(page, cover);
  await cover.click();
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expectRestored(page, cover, y);

  await openPreview(page, cover);
  await page.keyboard.press("Escape");
  await expectRestored(page, cover, y);
});

test("预览按钮打开后，关闭按钮将焦点交还原入口", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "预览讲义", exact: true });
  const y = await visitShelf(page, trigger);
  await openPreview(page, trigger);
  await page.getByRole("button", { name: "关闭预览" }).click();
  await expectRestored(page, trigger, y);
});

test("窄屏点击讲义封面，点击遮罩后恢复原位置", async ({ page }) => {
  const cover = page.locator(".sp-open-trigger");
  const y = await visitShelf(page, cover, 390);
  await openPreview(page, cover);
  await page.mouse.click(4, 4);
  await expectRestored(page, cover, y);
});

test("开启减少动态效果后可连续预览且没有持续播放的过渡", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const cover = page.locator("#sheet-1");
  const y = await visitShelf(page, cover);
  for (let i = 0; i < 2; i++) {
    await openPreview(page, cover);
    const moving = await page.locator("dialog.sp-lightbox").evaluate((el) =>
      el.getAnimations({ subtree: true }).some((a) => a.playState === "running" && a.effect.getComputedTiming().duration > 1),
    );
    expect(moving).toBe(false);
    await page.keyboard.press("Escape");
    await expectRestored(page, cover, y);
  }
});

test("打开与关闭预览不引起背景横向跳动，且最右侧封面与缩窄窗口选课条同步正常", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".edition-scheme")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#courses").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(page.locator("#courses")).toHaveClass(/is-settled/);

  // 选中最右侧《自动控制原理》，验证打开弹窗零横向跳动且可缩放窗口后安全落定
  const lastSheet = page.locator("#sheet-9");
  await lastSheet.click({ position: { x: 28, y: 140 } });
  await expect(page.locator(".sp-dossier-id h3")).toHaveText("自动控制原理");
  await page.waitForTimeout(480);

  const beforeBox = await lastSheet.locator(".cs-sheet").boundingBox();
  await lastSheet.click();
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveClass(/is-ready/);
  const duringBox = await lastSheet.locator(".cs-sheet").boundingBox();
  expect(Math.abs(duringBox.x - beforeBox.x)).toBeLessThanOrEqual(1.2);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(0);

  // 缩窄到 669px，横向选课条自动滚动让《自动控制原理》保持在可见区域内
  await page.setViewportSize({ width: 669, height: 844 });
  await page.waitForTimeout(260);
  const dockVis = await page.evaluate(() => {
    const dock = document.querySelector(".sp-mobile-dock");
    const active = dock?.querySelector(".sp-dock-pill.active");
    if (!dock || !active) return false;
    const d = dock.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    return a.left >= d.left - 1 && a.right <= d.right + 1;
  });
  expect(dockVis).toBe(true);

  // 窄屏通过“全部课程”切回第 1 门，不引起整页纵向跳动且选课条同步滚动到第 1 门
  await page.locator(".sp-catalogue-btn").click();
  const pickBtn = page.locator("#sp-library-overlay button", { hasText: "复变函数" });
  await pickBtn.scrollIntoViewIfNeeded();
  const yBefore = await page.evaluate(() => window.scrollY);
  await pickBtn.click();
  await expect.poll(async () => page.evaluate(() => {
    const dock = document.querySelector(".sp-mobile-dock");
    const active = dock?.querySelector(".sp-dock-pill.active");
    if (!dock || !active) return false;
    const d = dock.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    return a.left >= d.left - 1 && a.right <= d.right + 1;
  }), { timeout: 2500 }).toBe(true);
  const scrollDeltaY = await page.evaluate((y0) => Math.abs(window.scrollY - y0), yBefore);
  expect(scrollDeltaY).toBeLessThanOrEqual(2);
});

test("展开途中缩放窗口与搜索面板键盘交互正常", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".edition-scheme")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#sheet-1").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(page.locator("#courses")).toHaveClass(/is-settled/);

  // 展开途中缩放窗口，直接落定且无卡死隐藏
  await page.locator("#sheet-1").click();
  await page.setViewportSize({ width: 1200, height: 720 });
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveClass(/is-ready/);
  await expect(page.locator(".sp-lb-stage .cs-sheet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sp-lightbox[open]")).toHaveCount(0);

  // Ctrl+K 搜索弹窗输入、方向键高亮与遮罩关闭
  await page.keyboard.press("Control+k");
  const modal = page.locator(".slimsearch-modal");
  await expect(modal).toBeVisible();
  await modal.locator(".slimsearch-input").fill("拉普拉斯");
  await expect(modal.locator(".slimsearch-result-item").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.mouse.click(12, 12);
  await expect(modal).toHaveCount(0);
});

test("窄桌面能看到并选中书架两端的课程", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await visitShelf(page, page.locator("#sheet-1"), 1121);
  const tabs = page.locator(".sp-desk-2d [role='tab']");
  for (const width of [1121, 1210, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    const desk = await page.locator(".sp-desk-2d").boundingBox();
    const left = await tabs.first().boundingBox();
    const right = await tabs.last().boundingBox();
    expect(left.x).toBeGreaterThanOrEqual(desk.x);
    expect(right.x + right.width).toBeLessThanOrEqual(desk.x + desk.width);
    for (const tab of [tabs.last(), tabs.first()]) {
      await tab.click({ position: { x: 24, y: 145 } });
      await expect(tab).toHaveAttribute("aria-selected", "true");
    }
  }
});

test("窄屏可从书架目录进入全部笔记并筛选章节", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("avalanche:catalog-view", "cinema");
    localStorage.setItem("avalanche:course-view", "directory");
  });
  await page.goto("./");
  await expect(page.locator(".shelf-directory li")).toHaveCount(11);
  await page.locator("#latest").getByRole("link", { name: "全部笔记" }).click();
  await page.getByRole("button", { name: "信号与控制" }).click();
  await page.getByLabel("搜索课程或章节").fill("拉普拉斯");
  await page.locator(".pi-chapters a").click();
  await expect(page.locator(".vp-page-title h1")).toContainText("拉普拉斯变换");
  await expect(page.locator(".mobile-editor")).toBeVisible();
});
