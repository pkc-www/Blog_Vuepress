import assert from "node:assert/strict";
import test from "node:test";
import { makeDraft, newSource, prepareImage, restoreLineEndings } from "../src/.vuepress/platform/editor/document.mjs";
import { publishDraft, verifyEditorOwner } from "../src/.vuepress/platform/editor/github.mjs";
import { blocksOf, renderBlock } from "../src/.vuepress/platform/editor/preview.mjs";

const courses = ["电力电子基础"];
const source = newSource(courses[0], "开关变换器", courses);
const original = "---\r\ntitle: 原文章节\r\n---\r\n\r\n<PeDcDcLab />\r\n\r\n公式 $V_o=DV_i$。\r\n";
const repo = "/repos/pkc-www/Blog_Vuepress";
const owner = (path) => path === "/user" ? Response.json({ id: 182774016, login: "pkc-www" })
  : path === repo ? Response.json({ permissions: { push: true } }) : undefined;

test("editor and publishing require the owner's token before any writes", async () => {
  const draft = makeDraft(source, original, original);
  await assert.rejects(verifyEditorOwner("", () => assert.fail("Unexpected network")), /请填写/);
  const other = async (url, init) => {
    assert.equal(url, "https://api.github.com/user");
    assert.equal(init.method, "GET");
    assert.equal(init.headers.Authorization, "Bearer visitor-fixture");
    return Response.json({ id: 11, login: "pkc-www" });
  };
  await assert.rejects(verifyEditorOwner("visitor-fixture", other), /仅向 GitHub 账号 pkc-www/);
  await assert.rejects(publishDraft(draft, courses, "visitor-fixture", other), /仅向 GitHub 账号 pkc-www/);
  await assert.rejects(verifyEditorOwner("read-only", async (url) => {
    const { pathname } = new URL(url);
    return pathname === "/user" ? owner(pathname) : Response.json({ permissions: { push: false } });
  }), /Contents 读写权限/);
});

test("paragraphs retain original CRLF, YAML, math and Vue component source", () => {
  assert.equal(blocksOf(original).join(""), original);
  assert.equal(restoreLineEndings(original, original.replace(/\r\n/g, "\n")), original);
  assert.match(renderBlock("$x^2$"), /katex/);
  assert.doesNotMatch(renderBlock('<img src=x onerror="alert(1)">'), /<img/);
  assert.throws(() => newSource(courses[0], "../未公开", courses));
});

test("private drafts and diverged remote revisions stop before remote writes", async () => {
  const draft = makeDraft(source, "---\nvisibility: private\n---\n\n原文", original);
  await assert.rejects(publishDraft(draft, courses, "token", () => assert.fail("Unexpected network")), /非公开/);
  draft.text = original;
  let requests = 0;
  const remote = async (url, init) => {
    assert.equal(init.method, "GET");
    requests++;
    const identity = owner(new URL(url).pathname);
    if (identity) return identity;
    if (url.endsWith("/git/ref/heads/main")) return Response.json({ object: { sha: "oldhead" } });
    return Response.json({ type: "file", sha: "different", encoding: "base64", content: Buffer.from("另一个版本").toString("base64") });
  };
  await assert.rejects(publishDraft(draft, courses, "token", remote), /起始版本不同/);
  assert.equal(requests, 4);
});

test("one fast-forward updates both Markdown and pasted image", async () => {
  const asset = await prepareImage(new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)]));
  const draft = { ...makeDraft(source, original + `![](${asset.relative})\r\n`, original), assets: [asset] };
  const remote = async (url, init) => {
    const path = new URL(url).pathname;
    const body = init.body && JSON.parse(init.body);
    assert.equal(init.redirect, "error");
    const identity = owner(path);
    if (identity) return identity;
    if (path.endsWith("/git/ref/heads/main")) return Response.json({ object: { sha: "oldhead" } });
    if (path.includes("/contents/")) return Response.json({ type: "file", sha: "oldnote", encoding: "base64", content: Buffer.from(original).toString("base64") });
    if (path.endsWith("/git/commits/oldhead")) return Response.json({ tree: { sha: "oldtree" } });
    if (path.endsWith("/git/blobs")) return Response.json({ sha: body.encoding === "base64" ? "image" : "note" });
    if (path.endsWith("/git/trees")) {
      assert.equal(body.base_tree, "oldtree");
      assert.deepEqual(body.tree.map(({ sha }) => sha), ["image", "note"]);
      return Response.json({ sha: "newtree" });
    }
    if (path.endsWith("/git/commits")) {
      assert.deepEqual(body.parents, ["oldhead"]);
      assert.equal(body.tree, "newtree");
      return Response.json({ sha: "newhead" });
    }
    assert.equal(init.method, "PATCH");
    assert.deepEqual(body, { sha: "newhead", force: false });
    return Response.json({ object: { sha: "newhead" } });
  };
  assert.deepEqual(await publishDraft(draft, courses, "token", remote), { sha: "note", commit: "newhead" });
});
