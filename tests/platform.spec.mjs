import { expect, test } from "@playwright/test";

async function mockEditorAuth(page) {
  await page.route("https://api.github.com/user", (route) => route.fulfill({
    json: { id: route.request().headers().authorization === "Bearer owner-editor-fixture" ? 182774016 : 7 },
  }));
  await page.route("https://api.github.com/repos/pkc-www/Blog_Vuepress", (route) => route.fulfill({
    json: { permissions: { push: true } },
  }));
}

async function unlockEditor(page, credential = "owner-editor-fixture") {
  await page.getByLabel("GitHub 个人访问令牌").fill(credential);
  await page.getByRole("button", { name: "验证并打开编辑器" }).click();
}

test("public chapters retain the editor and link to the browser-only assistant", async ({ page, request }) => {
  await mockEditorAuth(page);
  const url = "post/信号与系统/第6章-拉普拉斯变换.html";
  await page.goto(url);
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "问本章", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "知识助手", exact: true })).toBeVisible();
  expect((await request.get("knowledge/passages.json")).status()).toBe(200);
  expect((await request.get("api/assistant/settings")).status()).toBe(404);
  expect((await request.get("research/")).status()).toBe(404);
  await page.getByRole("button", { name: "工具", exact: true }).click();
  await page.locator(".tool-links").getByRole("link", { name: "编辑笔记", exact: true }).click();
  await expect(page.getByLabel("文章与本地草稿")).toHaveCount(0);
  await unlockEditor(page, "visitor-editor-fixture");
  await expect(page.getByRole("alert")).toHaveText("笔记编辑器仅向 GitHub 账号 pkc-www 开放。");
  await expect(page.getByLabel("文章与本地草稿")).toHaveCount(0);
  await unlockEditor(page);
  await expect(page.getByText("已载入本站公开快照")).toBeVisible();
  await expect(page.getByLabel("文章与本地草稿").locator("option:checked")).toHaveText("第6章 拉普拉斯变换");
  await page.getByRole("button", { name: "锁定编辑器" }).click();
  await expect(page.getByLabel("GitHub 个人访问令牌")).toHaveValue("");
  await expect(page.getByLabel("文章与本地草稿")).toHaveCount(0);
});

test("public assistant calls the configured URL and keeps credentials and history within the browser profile", async ({ page, browser }) => {
  const endpoint = "https://fixture-model.example/custom/dialog/?api-version=1";
  const requests = [];
  await page.route((url) => url.href === endpoint, async (route) => {
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type",
      "Access-Control-Allow-Methods": "POST" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    requests.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toBe("Bearer public-fixture-key");
    await route.fulfill({ headers, json: { choices: [{ message: { content: "**浏览器模型示例** $y=x^2$ [1]" } }] } });
  });
  await page.goto("notes/ask.html");
  const publicPage = page.url();
  await expect(page.getByRole("heading", { name: "知识助手", exact: true })).toHaveCount(1);
  const send = page.getByRole("button", { name: "发送", exact: true });
  await expect(send).toBeDisabled();
  await page.getByLabel("服务地址").fill(endpoint);
  await page.getByLabel("模型名").fill("fixture-browser");
  await page.getByLabel("API 密钥").fill("public-fixture-key");
  await page.getByRole("button", { name: "保存设置" }).click();
  await expect(send).toBeEnabled();
  expect(requests).toHaveLength(0);
  await page.getByLabel("消息", { exact: true }).fill("收敛域的 **定义** 是什么？$x^2$");
  await send.click();
  await expect(page.locator(".turn.assistant strong").last()).toHaveText("浏览器模型示例");
  await expect(page.locator(".turn.assistant math")).toBeVisible();
  await expect(page.locator(".turn.user math")).toBeVisible();
  await expect(page.getByRole("link", { name: "[1]", exact: true })).toBeVisible();
  expect(requests[0].model).toBe("fixture-browser");
  expect(JSON.parse(requests[0].messages.at(-1).content).references.length).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\?chat=/);
  await page.reload();
  await expect(page.locator(".turn.assistant math")).toBeVisible();
  await expect(send).toBeEnabled();

  const anotherBrowser = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const anotherPage = await anotherBrowser.newPage();
    await anotherPage.goto(publicPage);
    await expect(anotherPage.getByLabel("服务地址")).toHaveValue("");
    await expect(anotherPage.getByRole("button", { name: "发送", exact: true })).toBeDisabled();
    await expect(anotherPage.locator(".turn")).toHaveCount(0);
    await expect(anotherPage.locator(".delete-conversation")).toHaveCount(0);
    expect(await anotherPage.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { await anotherBrowser.close(); }

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".delete-conversation").click();
  await expect(page.getByText("已删除对话。")).toBeVisible();
  await expect(page).toHaveURL(publicPage);
  await page.reload();
  await expect(page.getByText("暂无历史对话。")).toBeVisible();
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page.getByLabel("服务地址")).toHaveValue(endpoint);
  await expect(page.getByLabel("API 密钥", { exact: true })).toHaveValue("");
  await page.getByLabel("清除之前保存的密钥").check();
  await page.getByRole("button", { name: "保存设置" }).click();
  await expect(send).toBeDisabled();
});

test("Markdown, a pasted image and Mermaid survive reload at mobile width", async ({ page }) => {
  await mockEditorAuth(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("notes/editor.html");
  await unlockEditor(page);
  await page.getByLabel("文章与本地草稿").selectOption({ label: "复变函数测试题" });
  await expect(page.getByText("已载入本站公开快照")).toBeVisible();
  await page.getByRole("button", { name: "全文源码" }).click();
  const code = page.getByLabel("Markdown 全文源码");
  const original = await code.inputValue();
  const diagram = "\n\n" + "```mermaid\ngraph TD\nA --> B\n```\n";
  await code.fill(original + "\n\n验证公式 $x^2$。\n" + diagram);
  await code.press("Control+End");
  await code.evaluate((element) => {
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j1ioAAAAASUVORK5CYII="), (value) => value.charCodeAt(0));
    data.items.add(new File([bytes], "paste.png", { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(code).toHaveValue(/clipboard-/);
  await expect(page.getByText("草稿已保存在此浏览器")).toBeVisible();
  const note = await page.getByLabel("文章与本地草稿").inputValue();
  await page.reload();
  await expect(page.getByLabel("文章与本地草稿")).toHaveCount(0);
  await unlockEditor(page);
  await page.getByLabel("文章与本地草稿").selectOption(note);
  await expect(page.getByText("已恢复此浏览器的草稿")).toBeVisible();
  await expect(page.locator(".note-editor .katex").first()).toBeVisible();
  await expect(page.locator(".note-editor .diagram iframe")).toHaveCount(1);
  await expect(page.locator(".note-editor img[src^='blob:']")).toHaveCount(1);
  await page.locator("html").evaluate((element) => { element.dataset.theme = "dark"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});
