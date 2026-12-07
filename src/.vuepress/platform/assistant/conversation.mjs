export const conversationSummary = ({ id, title, updatedAt, turns }) => ({ id, title, updatedAt, turnCount: turns.length });

export function conversationContext(turns) {
  return turns.slice(-10).flatMap(({ question, selectedText, answer, sources }) => {
    const references = sources.map(({ id, heading, text }) => `[${id}] ${heading}\n${text}`).join("\n\n");
    const prompt = [question, selectedText ? "附加文本\n" + selectedText : "", references ? "该轮引文\n" + references : ""]
      .filter(Boolean).join("\n\n");
    return [{ role: "user", content: prompt.slice(0, 20000) }, { role: "assistant", content: answer.slice(0, 20000) }];
  });
}

export function recordTurn(id, previous, values, { answer, sources }) {
  const question = values.question.trim();
  const selectedText = typeof values.selectedText === "string" ? values.selectedText.trim() : "";
  const turn = { question, selectedText, answer, sources };
  const title = previous?.title ?? Array.from(question.replace(/\s+/gu, " ")).slice(0, 54).join("");
  return { version: 1, id, title, updatedAt: new Date().toISOString(), turns: [...(previous?.turns ?? []), turn] };
}
