import { randomUUID } from "node:crypto";
import { watch } from "node:fs";
import { mkdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { App, Plugin } from "vuepress/core";
import type { UserConfig } from "vite";
import { checkPublicDependencies } from "../../../scripts/check-public.mjs";
import { checkPdfOutput, readPdfCatalog, resolvePdfChapters } from "../../../scripts/check-pdf-library.mjs";
import { assertPublicPage, buildKnowledge, importedImages } from "../platform/catalog/build.mjs";
import { pdfPath } from "../platform/pdfs/library.mjs";

export function knowledgePlugin(): Plugin {
  let assets = new Map<string, string>();
  let pdfs = [];
  const refresh = async (app: App) => {
    const result = buildKnowledge(app.pages);
    assets = result.assets;
    const corpus = app.dir.cache("private-assistant-corpus.json");
    const pending = corpus + ".tmp-" + randomUUID();
    await mkdir(dirname(corpus), { recursive: true });
    try {
      await writeFile(pending, JSON.stringify({ version: 1, chapters: result.chapters, passages: result.passages }));
      await rename(pending, corpus);
    } finally {
      await unlink(pending).catch((error) => { if (error.code !== "ENOENT") throw error; });
    }
    await app.writeTemp("knowledge-catalog.js", `export default ${JSON.stringify(result.chapters)};\n`);
    const documents = resolvePdfChapters(await readPdfCatalog(app.dir.source()), result.chapters);
    pdfs = await Promise.all(documents.map(async (document) => ({
      ...document,
      bytes: document.url
        ? document.bytes
        : (await stat(app.dir.source(`.vuepress/public${pdfPath(document.id)}`))).size,
    })));
    await app.writeTemp("pdf-library.js", `export default ${JSON.stringify(pdfs)};\n`);
  };
  return {
    name: "public-course-knowledge",
    async extendsPage(page, app) {
      if (!page.filePathRelative) return;
      assertPublicPage(page);
      const dependencies = [...page.deps, ...importedImages(page.contentRendered)];
      await checkPublicDependencies(app.dir.source(), dependencies, page.filePathRelative);
    },
    onPrepared: refresh,
    onGenerated: async (app) => {
      await Promise.all([...assets].map(async ([name, content]) => {
        const path = app.dir.dest(`knowledge/${name}`);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, content);
      }));
      await checkPdfOutput(app.dir.dest(), pdfs);
    },
    extendsBundlerOptions(options, app) {
      const config = (options.viteOptions ??= {}) as UserConfig;
      const server = (config.server ??= {});
      const access = (server.fs ??= {});
      access.deny = [
        ...(access.deny ?? [".env", ".env.*", "*.{crt,pem}", "**/.git/**"]),
        "**/{research-private,_资料,_待删除,_备份,.obsidian,copilot,.assistant-conversations}/**",
        "**/private-assistant-corpus.json*",
        "**/post/**/*.pdf",
      ];
      (config.plugins ??= []).push({
        name: "public-course-dev-assets",
        configureServer(server) {
          const prefix = `${app.options.base}knowledge/`;
          server.middlewares.use((req, res, next) => {
            const url = req.url?.split("?")[0] ?? "";
            if (!url.startsWith(prefix)) return next();
            let name: string;
            try { name = decodeURIComponent(url.slice(prefix.length)); }
            catch { res.statusCode = 400; res.end(); return; }
            const data = assets.get(name);
            if (data === undefined) { res.statusCode = 404; res.end(); return; }
            res.setHeader("Content-Type", name.endsWith(".json") ? "application/json; charset=utf-8" : "text/plain; charset=utf-8");
            res.end(data);
          });
        },
      });
    },
    onWatched(app, watchers) {
      // Core replaces app.pages before emitting the corresponding temp page or route.
      let timer: ReturnType<typeof setTimeout>;
      const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { void refresh(app); }, 180); };
      const pages = watch(app.dir.temp("pages/post"), { recursive: true }, schedule);
      const routes = watch(app.dir.temp("internal"), (_, name) => { if (name === "routes.js") schedule(); });
      watchers.push({ close() { clearTimeout(timer); pages.close(); routes.close(); } });
    },
  };
}
