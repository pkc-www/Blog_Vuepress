import { citationURL, renderMessage } from "./chat-markdown.mjs";

export function mountChat(root, api, { useLaunchLink = false, replaceURL } = {}) {
  const byId = (id) => root.querySelector("#" + id);
  const settings = byId("settings");
  const settingsButton = byId("settings-button");
  const question = byId("question");
  const selectedText = byId("selected-text");
  const thread = byId("thread");
  const lookup = byId("lookup");
  const buttons = { send: byId("send"), cancel: byId("cancel"), find: byId("find") };
  const attached = new Map();
  const drafts = new Map();
  const mobile = matchMedia("(max-width: 700px)");
  let conversation = freshConversation();
  let conversations = [];
  let navigating = false;
  let searchGeneration = 0;
  let historyError = false;
  let model;
  let active;

  if (mobile.matches) byId("history-panel").open = false;

  function freshConversation() {
    return { id: crypto.randomUUID(), turnCount: 0 };
  }

  function item(tag, text) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    return element;
  }

  function sourceLink(source, label) {
    const url = citationURL(source);
    if (!url) return item("span", label);
    const link = item("a", label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function openSettings(open) {
    settings.hidden = !open;
    settingsButton.setAttribute("aria-expanded", String(open));
  }

  function reflectSettings(value) {
    model = value.browserOnly && !value.hasKey ? "" : value.model;
    byId("endpoint").value = value.endpoint;
    byId("protocol").value = value.protocol ?? "chat-completions";
    byId("model").value = value.model;
    byId("key").value = "";
    byId("key").placeholder = value.hasKey ? "已保存，留空则沿用" : "";
    byId("clear-key-label").hidden = !value.hasKey;
    byId("clear-key").checked = false;
    byId("key-hint").textContent = value.browserOnly
      ? "配置与历史保存在当前浏览器。发送时，你的消息和引文会直接发给所选模型服务。"
      : "密钥由本地工作区保存，模型请求由本机服务发送。";
    updateControls();
  }

  settingsButton.addEventListener("click", () => openSettings(settings.hidden));
  settings.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = settings.querySelector("button");
    submit.disabled = true;
    try {
      reflectSettings(await api("settings", "PUT", {
        endpoint: byId("endpoint").value, model: byId("model").value, protocol: byId("protocol").value,
        key: byId("key").value, clearKey: byId("clear-key").checked,
      }));
      openSettings(!model);
      byId("message").textContent = model ? "设置已保存。" : "已清除 API 密钥。";
      if (model) question.focus();
    } catch (error) { byId("message").textContent = error.message; }
    finally { submit.disabled = false; }
  });

  function renderAttached() {
    const list = byId("attached");
    list.replaceChildren(...[...attached.values()].map((source) => {
      const li = item("li");
      const remove = item("button", source.heading + " ×");
      remove.type = "button";
      remove.setAttribute("aria-label", "移除引文 " + source.heading);
      remove.addEventListener("click", () => { attached.delete(source.ref); renderAttached(); });
      li.append(remove);
      return li;
    }));
    list.hidden = !attached.size;
  }

  async function search() {
    const query = lookup.value.trim() || question.value.trim();
    if (!query) { byId("search-status").textContent = "请输入检索词。"; return; }
    buttons.find.disabled = true;
    byId("search-status").textContent = "正在查找…";
    byId("results").replaceChildren();
    const generation = ++searchGeneration;
    try {
      const results = await api("search", "POST", { query });
      if (generation !== searchGeneration) return;
      byId("search-status").textContent = results.length ? `找到 ${results.length} 段` : "没有匹配的课程段落。";
      byId("results").replaceChildren(...results.map((source) => {
        const li = item("li");
        li.className = "source";
        const preview = item("details");
        const excerpt = item("p", source.text);
        const select = item("button", "附上选中文字");
        select.type = "button";
        select.addEventListener("mousedown", (event) => event.preventDefault());
        select.addEventListener("click", () => {
          const choice = window.getSelection();
          if (!choice?.rangeCount || !excerpt.contains(choice.getRangeAt(0).commonAncestorContainer) || !choice.toString().trim()) {
            byId("search-status").textContent = "请先在这段引文中选中文字。";
            return;
          }
          const combined = [selectedText.value.trim(), choice.toString().trim()].filter(Boolean).join("\n\n");
          if (combined.length > selectedText.maxLength) {
            byId("search-status").textContent = "附加文字已达长度上限。";
            return;
          }
          selectedText.value = combined;
          byId("search-status").textContent = "已添加选中文字。";
        });
        preview.append(item("summary", source.course + " · " + source.heading), excerpt, select);
        const add = item("button", "附上这段");
        add.type = "button";
        add.addEventListener("click", () => {
          if (attached.size >= 8 && !attached.has(source.ref)) {
            byId("search-status").textContent = "每条消息最多附上八段。";
            return;
          }
          attached.set(source.ref, source);
          renderAttached();
        });
        li.append(preview, add, " ", sourceLink(source, "查看原文"));
        return li;
      }));
    } catch (error) {
      if (generation === searchGeneration) byId("search-status").textContent = error.message;
    } finally {
      if (generation === searchGeneration) buttons.find.disabled = false;
    }
  }
  buttons.find.addEventListener("click", search);
  lookup.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); if (!buttons.find.disabled) void search(); }
  });

  function renderTurn(role, content, sources = [], attachmentCount = 0, context = "") {
    const turn = item("article");
    turn.className = "turn " + role;
    const heading = item("strong", role === "user" ? "你" : "知识助手");
    const message = item("div");
    message.className = "message-content";
    message.innerHTML = renderMessage(content, sources);
    turn.append(heading, message);
    if (attachmentCount) turn.append(item("small", `附带 ${attachmentCount} 项参考资料`));
    if (context) {
      const text = item("details");
      const excerpt = item("p", context);
      excerpt.className = "plain-context";
      text.append(item("summary", "附加文本"), excerpt);
      turn.append(text);
    }
    if (sources.length) {
      const details = item("details");
      details.append(item("summary", "本轮引用"));
      const list = item("ul");
      for (const source of sources) {
        const li = item("li");
        li.append(sourceLink(source, `[${source.id}] ${source.title} · ${source.heading}`));
        list.append(li);
      }
      details.append(list);
      turn.append(details);
    }
    thread.append(turn);
    return turn;
  }

  function updateControls() {
    buttons.send.disabled = Boolean(active || navigating || historyError || !model);
    buttons.cancel.hidden = !active;
    byId("waiting").hidden = !active;
    byId("reset").disabled = Boolean(active || navigating);
    for (const button of byId("conversation-list").querySelectorAll("button")) {
      button.disabled = Boolean(active || navigating);
    }
  }

  function rememberConversation(next) {
    conversations = [next, ...conversations.filter(({ id }) => id !== next.id)];
    renderConversations();
  }

  function renderConversations() {
    const list = byId("conversation-list");
    const savedIds = new Set(conversations.map(({ id }) => id));
    const pending = [...drafts].filter(([id]) => !savedIds.has(id) && id !== conversation.id)
      .map(([id, draft]) => ({ id, title: "草稿 · " + [...(draft.question.trim() || draft.text.trim() || "参考资料")].slice(0, 30).join("") }));
    const entries = [...conversations, ...pending];
    list.replaceChildren(...entries.map(({ id, title }) => {
      const entry = item("li");
      const open = item("button", title);
      open.type = "button";
      if (id === conversation.id) open.setAttribute("aria-current", "page");
      open.addEventListener("click", () => void openConversation(id));
      entry.append(open);
      if (savedIds.has(id)) {
        const remove = item("button", "删除");
        remove.type = "button";
        remove.className = "delete-conversation";
        remove.setAttribute("aria-label", "删除对话：" + title);
        remove.addEventListener("click", () => void deleteConversation(id, title));
        entry.append(remove);
      }
      return entry;
    }));
    byId("history-status").textContent = entries.length ? "" : "暂无历史对话。";
    updateControls();
  }

  function reflectLocation() {
    const url = new URL(location.href);
    if (conversation.turnCount) url.searchParams.set("chat", conversation.id);
    else url.searchParams.delete("chat");
    if (replaceURL) replaceURL(url);
    else window.history.replaceState(null, "", url.pathname + url.search);
  }

  function changeConversation(next, { keepDraft = true } = {}) {
    if (keepDraft && (question.value || selectedText.value || attached.size)) {
      drafts.set(conversation.id, { question: question.value, text: selectedText.value, sources: [...attached] });
    } else {
      drafts.delete(conversation.id);
    }
    conversation = { id: next.id, turnCount: next.turnCount };
    historyError = false;
    const draft = drafts.get(next.id);
    question.value = draft?.question ?? "";
    selectedText.value = draft?.text ?? "";
    attached.clear();
    for (const [ref, source] of draft?.sources ?? []) attached.set(ref, source);
    renderAttached();
    searchGeneration++;
    lookup.value = "";
    buttons.find.disabled = false;
    byId("results").replaceChildren();
    byId("search-status").textContent = "";
    byId("message").textContent = "";
    thread.replaceChildren();
    for (const turn of next.turns ?? []) {
      renderTurn("user", turn.question, [], turn.sources.length, turn.selectedText);
      renderTurn("assistant", turn.answer, turn.sources);
    }
    reflectLocation();
    renderConversations();
  }

  function forgetConversation(id) {
    conversations = conversations.filter((entry) => entry.id !== id);
    drafts.delete(id);
    if (conversation.id === id) changeConversation(freshConversation(), { keepDraft: false });
    else {
      reflectLocation();
      renderConversations();
    }
  }

  async function deleteConversation(id, title) {
    if (active || navigating || !window.confirm(`永久删除「${title}」及其中的消息和引文？`)) return;
    navigating = true;
    updateControls();
    try {
      await api("conversations/" + encodeURIComponent(id), "DELETE");
      forgetConversation(id);
      byId("message").textContent = "已删除对话。";
      if (!conversation.turnCount) question.focus({ preventScroll: true });
    } catch (error) { byId("message").textContent = error.message; }
    finally { navigating = false; updateControls(); }
  }

  async function openConversation(id) {
    if (active || navigating || (id === conversation.id && !historyError)) return;
    navigating = true;
    updateControls();
    try {
      const unsent = drafts.has(id) && !conversations.some((entry) => entry.id === id);
      const next = unsent ? { id, turnCount: 0 } : await api("conversations/" + encodeURIComponent(id));
      changeConversation(next);
      if (mobile.matches) byId("history-panel").open = false;
    } catch (error) {
      if (error.status === 404) forgetConversation(id);
      byId("message").textContent = error.message;
    }
    finally { navigating = false; updateControls(); }
  }

  byId("compose").addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text || active || navigating || historyError || !model) return;
    const context = selectedText.value.trim();
    const references = [...attached.keys()];
    const controller = new AbortController();
    active = controller;
    updateControls();
    byId("message").textContent = "";
    const preview = renderTurn("user", text, [], references.length, context);
    preview.scrollIntoView({ block: "nearest" });
    question.value = "";
    try {
      const response = await api("chat", "POST", {
        question: text, refs: references, selectedText: context,
        auto: byId("auto").checked, conversationId: conversation.id, expectedTurns: conversation.turnCount,
      }, controller.signal);
      renderTurn("assistant", response.answer, response.sources).scrollIntoView({ block: "nearest" });
      if (response.historyError) {
        historyError = true;
        byId("message").textContent = "本轮历史记录保存失败。请复制所需内容，再重新打开历史对话或开始新对话。";
      } else {
        conversation = response.conversation;
        reflectLocation();
        rememberConversation(conversation);
      }
      for (const id of references) attached.delete(id);
      if (selectedText.value.trim() === context) selectedText.value = "";
      renderAttached();
    } catch (error) {
      preview.remove();
      if (!question.value) question.value = text;
      if (error.status === 404 || (error.status === 409 && error.message.includes("重新打开"))) historyError = true;
      byId("message").textContent = controller.signal.aborted ? "已停止，可继续编辑消息。" : error.message;
    } finally {
      active = undefined;
      updateControls();
      question.focus({ preventScroll: true });
    }
  });
  question.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!buttons.send.disabled) byId("compose").requestSubmit();
    }
  });
  buttons.cancel.addEventListener("click", () => active?.abort());
  byId("reset").addEventListener("click", () => {
    if (active || navigating) return;
    changeConversation(freshConversation());
    if (mobile.matches) byId("history-panel").open = false;
    question.focus();
  });

  async function start() {
    const access = new URLSearchParams(location.hash.slice(1)).get("access");
    if (useLaunchLink && location.hash) window.history.replaceState(null, "", location.pathname + location.search);
    try {
      if (useLaunchLink && access) {
        // An already exchanged launch link may still have an authorized session.
        try { await api("session", "POST", { key: access }); } catch { /* settings verifies the session */ }
      }
      const config = await api("settings");
      reflectSettings(config);
      byId("actions").hidden = false;
      byId("conversation-area").hidden = false;
      if (!model) openSettings(true);
      const wanted = new URL(location.href).searchParams.get("chat");
      const recent = await api("conversations");
      conversations = recent;
      renderConversations();
      if (wanted) await openConversation(wanted);
    } catch (error) { byId("message").textContent = error.message; }
  }
  void start();
  if (useLaunchLink) window.addEventListener("hashchange", start);
  return () => { active?.abort(); window.removeEventListener("hashchange", start); };

}
