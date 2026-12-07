import test from "node:test";
import assert from "node:assert/strict";
import { prepareIndex, readPassages, retrieve } from "../src/.vuepress/platform/assistant/retrieval.mjs";
import { buildRequest, completionEndpoint, requestCompletion } from "../src/.vuepress/platform/assistant/model.mjs";

const chapter = { path: "/post/%E4%BF%A1%E5%8F%B7/dft.html", course: "信号与系统", title: "离散傅里叶变换" };
const power = { path: "/post/电路/rc.html", course: "电路", title: "一阶电路" };
const chapters = [chapter, power];
const corpus = { version: 1, passages: [
  { path: "/post/信号/dft.html", anchor: "dft", heading: "DFT 的性质", text: "DFT 将信号展开到离散频率。source example" },
  { path: chapter.path, anchor: "dft", heading: "DFT 的性质", text: "另一个 DFT 选段。" },
  { path: chapter.path, anchor: "fft", heading: "快速算法", text: "FFT 加速离散傅里叶变换。" },
  { path: power.path, anchor: "响应", heading: "阶跃响应", text: "RC 的响应时间由时间常数决定。" },
  { path: "/research/secret.html", anchor: "hidden", heading: "未发布", text: "私人文档" },
  { path: "/post/broken/note.html", anchor: "", heading: "不在清单", text: "草稿" },
] };
const docs = readPassages(corpus, chapters);
const index = prepareIndex(docs);
const results = retrieve(index, "DFT");

test("public manifest controls paths and canonical metadata; inconsistent formats fail", () => {
  assert.equal(docs.length, 4);
  assert.equal(docs[0].path, chapter.path);
  assert.equal(docs[0].title, chapter.title);
  assert.equal(docs[0].course, chapter.course);
  assert.throws(() => readPassages({ version: 2 }, chapters));
});

test("Chinese terms, adjoining English acronyms and scoped overview have stable source links", () => {
  assert.equal(retrieve(index, "请问时间常数是什么？")[0].anchor, "响应");
  assert.equal(retrieve(index, "DFT的性质")[0].anchor, "dft");
  assert.deepEqual(results.map(({ id, anchor }) => [id, anchor]), [[1, "dft"]]);
  assert.equal(retrieve(index, "RC").length, 1);
  assert.deepEqual(retrieve(index, "DFT", power.path), []);
  assert.deepEqual(retrieve(index, "unrepresented"), []);
  assert.deepEqual(retrieve(index, ""), []);
  assert.deepEqual(retrieve(index, "", chapter.path).map((x) => x.anchor), ["dft", "fft"]);
});

test("retrieve includes hits late in a long source within the displayed excerpt", () => {
  const text = "信号".repeat(600) + "采样混叠发生在此处。" + "结束".repeat(400);
  const [source] = retrieve(prepareIndex([{ ...docs[0], text }]), "采样混叠");
  assert.match(source.text, /采样混叠发生在此处/);
  assert.ok(source.text.length <= 622);
});

test("model endpoints preserve custom paths, trailing slash and non-secret parameters", () => {
  assert.equal(completionEndpoint(" https://host.example/ "), "https://host.example/");
  const custom = "https://host.example/ai/ask/?api-version=2025-01-01";
  assert.equal(completionEndpoint(custom), custom);
  assert.equal(completionEndpoint("http://[::1]:8000/v1"), "http://[::1]:8000/v1");
  for (const url of ["http://host.example", "http://localhost.example", "file:///x", "https://key@host.example",
    "https://host.example?key=secret", "https://host.example?api_key=secret", "https://host.example/#token"]) {
    assert.throws(() => completionEndpoint(url));
  }
});

test("free-form questions use ordinary previous turns with optional reference excerpts", () => {
  const history = [{ role: "user", content: "上一个问题" }, { role: "assistant", content: "上轮回答" }];
  const req = buildRequest({
    model: "local-model", question: "它为什么成立？", history, selectedText: "我选中的原文",
    sources: [{ ...results[0], privateDraft: "must-never-send" }],
  });
  assert.deepEqual(req.messages.slice(1, -1), history);
  const data = JSON.parse(req.messages.at(-1).content);
  assert.equal(data.question, "它为什么成立？");
  assert.equal(data.selectedText, "我选中的原文");
  assert.deepEqual(Object.keys(data.references[0]), ["id", "course", "title", "heading", "text"]);
  assert.doesNotMatch(JSON.stringify(req), /must-never-send/);
  assert.equal(buildRequest({ question: "你好", history, sources: [], model: "local" }).messages.at(-1).content, "你好");
});

test("mock completion sends only the intended payload and keeps credentials off redirects", async () => {
  const payload = buildRequest({ question: "DFT", model: "local", selectedText: "", history: [], sources: results });
  const options = { endpoint: "https://host.example/custom/chat", key: "secret", payload };
  const reply = await requestCompletion(options, async (url, init) => {
    assert.equal(url, options.endpoint);
    assert.equal(init.headers.Authorization, "Bearer secret");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.deepEqual(JSON.parse(init.body), payload);
    assert.doesNotMatch(init.body, /secret/);
    return Response.json({ choices: [{ message: { content: "答案 [1] 与未提供的 [7]" } }] });
  });
  assert.match(reply, /答案 \[1\]/);
  await assert.rejects(requestCompletion(options, async () => Response.json({ error: "hidden" }, { status: 429 })), /429/);
  await assert.rejects(requestCompletion(options, async () => Response.json({ choices: [] })), /未返回/);
  await assert.rejects(requestCompletion(options, async () => { throw new TypeError("offline"); }), /无法连接/);
});

test("Responses on a custom endpoint sends prior turns and extracts only answer text", async () => {
  const protocol = "responses";
  const history = [{ role: "user", content: "前一个问题" }, { role: "assistant", content: "前一个回答" }];
  const payload = buildRequest({ protocol, question: "继续", model: "local", history, sources: [] });
  const endpoint = "https://host.example/custom/?api-version=1";
  const answer = await requestCompletion({ endpoint, protocol, key: "", payload }, async (url, init) => {
    assert.equal(url, endpoint);
    const body = JSON.parse(init.body);
    assert.deepEqual(body.input, [...history, { role: "user", content: "继续" }]);
    assert.equal(body.store, false);
    assert.equal(Object.hasOwn(body, "messages"), false);
    return Response.json({ output: [
      { type: "reasoning", summary: [{ type: "summary_text", text: "推理摘要" }] },
      { type: "message", content: [{ type: "output_text", text: "后续回答" }] },
    ] });
  });
  assert.equal(answer, "后续回答");
});
