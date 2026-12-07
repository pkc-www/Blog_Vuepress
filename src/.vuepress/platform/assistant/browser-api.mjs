import { buildRequest, completionEndpoint, defaultProtocol, protocols, requestCompletion } from "./model.mjs";
import { readPassages } from "./retrieval.mjs";
import { citationsFor, indexPassages, searchPassages } from "./grounding.mjs";
import { conversationContext, conversationSummary, recordTurn } from "./conversation.mjs";
import { readLocal, updateLocal } from "./browser-storage.mjs";

const empty = { endpoint: "", model: "", protocol: defaultProtocol, key: "" };
const unavailable = (status, message) => Object.assign(Error(message), { status });
const readConfig = async () => await readLocal("config", "model") ?? empty;
function settingsInfo({ endpoint, model, protocol, key }) {
  return { endpoint, model, protocol, hasKey: Boolean(key), browserOnly: true };
}

function saveConfig(values) {
  return updateLocal("config", "model", (current = empty) => {
    const endpoint = completionEndpoint(values.endpoint);
    const model = values.model.trim();
    const protocol = values.protocol;
    if (!model || model.length > 240 || !protocols.includes(protocol)) throw Error("请填写有效的模型名和接口格式。");
    const key = values.key.trim();
    if (key.length > 4096) throw Error("API 密钥过长。");
    if (!key && !values.clearKey && (!current.key || new URL(current.endpoint).origin !== new URL(endpoint).origin)) {
      throw Error("请填写这个模型服务的 API 密钥。");
    }
    return { endpoint, model, protocol, key: key || (values.clearKey ? "" : current.key) };
  });
}

function requireCurrent(record, expectedTurns) {
  if (!record && expectedTurns > 0) throw unavailable(404, "这条对话已删除。请打开其他历史对话或开始新对话。");
  if ((record?.turns.length ?? 0) !== expectedTurns) throw unavailable(409, "这条对话已更新，请重新打开后再发送。");
}

export function createBrowserApi(corpusUrl, chapters) {
  let corpus;
  function load() {
    corpus ??= (async () => {
      const response = await fetch(corpusUrl, { credentials: "omit", redirect: "error" });
      if (!response.ok) throw Error("course index unavailable");
      return indexPassages(readPassages(await response.json(), chapters), (_, index) => String(index));
    })().catch(() => {
      corpus = undefined;
      throw unavailable(409, "暂时无法读取公开课程索引，请刷新后重试。");
    });
    return corpus;
  }

  return async (path, method = "GET", values, cancel) => {
    if (path === "settings") return settingsInfo(method === "PUT" ? await saveConfig(values) : await readConfig());
    if (path === "search") return searchPassages(load, values.query);
    if (path === "conversations") {
      return (await readLocal("chats")).map(conversationSummary)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
    }
    const match = /^conversations\/([0-9a-f-]{36})$/u.exec(path);
    if (match) {
      const [, id] = match;
      if (method === "DELETE") {
        await updateLocal("chats", id, () => undefined);
        return { deleted: true };
      }
      const record = await readLocal("chats", id);
      if (!record) throw unavailable(404, "这条历史对话不存在。");
      return { ...conversationSummary(record), turns: record.turns };
    }
    if (path !== "chat") throw unavailable(404, "助手操作不存在。");
    const config = await readConfig();
    if (!config.key) throw Error("请先填写自己的模型接口和 API 密钥。");
    const { question, selectedText, conversationId: id, expectedTurns } = values;
    const previous = await readLocal("chats", id);
    requireCurrent(previous, expectedTurns);
    const history = conversationContext(previous?.turns ?? []);
    const sources = await citationsFor(load, { ...values, history });
    const payload = buildRequest({ ...config, question, selectedText, sources, history });
    const timeout = AbortSignal.timeout(90_000);
    const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
    let answer;
    try { answer = await requestCompletion({ ...config, payload, signal, browser: true }); }
    catch (error) {
      if (timeout.aborted && !cancel?.aborted) throw Error("模型请求已超时，可重新发送。");
      throw error;
    }
    const record = recordTurn(id, previous, values, { answer, sources });
    try {
      await updateLocal("chats", id, (current) => { requireCurrent(current, expectedTurns); return record; });
    } catch (error) {
      if (error.status) throw error;
      return { answer, sources, historyError: true };
    }
    return { answer, sources, conversation: conversationSummary(record) };
  };
}
