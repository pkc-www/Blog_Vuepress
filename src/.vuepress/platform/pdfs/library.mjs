export const pdfDirectory = "course-pdfs";
export const pdfLibraryRoute = "/notes/pdfs.html";
export const pdfTypes = { slides: "课件", handwritten: "手写笔记" };

export const pdfFilename = (id) => `${id}.pdf`;
export const pdfPath = (id) => `/${pdfDirectory}/${pdfFilename(id)}`;
export const isExternalPdf = (document) => typeof document?.url === "string" && /^https:\/\/[^\s]+$/u.test(document.url);
export const pdfSourceUrl = (document, withBase = (path) => path) =>
  (isExternalPdf(document) ? document.url : withBase(pdfPath(document.id)));

export function chapterKey(path) {
  if (typeof path !== "string") return "";
  try {
    const decoded = decodeURI(path);
    return /^\/post\/[^/?#]+\/[^/?#]+\.html$/u.test(decoded) ? decoded : "";
  } catch { return ""; }
}

export function pdfsForChapter(documents, path) {
  const key = chapterKey(path);
  if (!key) return [];
  const [, , course] = key.split("/");
  return documents.filter((document) => document.course === course && (!document.chapter || chapterKey(document.chapter) === key));
}

export function pdfsForCourse(documents, path) {
  if (typeof path !== "string") return [];
  const course = /^\/post\/([^/?#]+)\/(?:index\.html)?$/u.exec(path)?.[1];
  if (!course) return [];
  try { return documents.filter((document) => document.course === decodeURIComponent(course)); }
  catch { return []; }
}

export function pdfLibraryLink({ chapter, pdf } = {}) {
  const query = new URLSearchParams();
  if (chapter) query.set("chapter", chapter);
  if (pdf) query.set("pdf", pdf);
  return query.size ? `${pdfLibraryRoute}?${query}` : pdfLibraryRoute;
}
