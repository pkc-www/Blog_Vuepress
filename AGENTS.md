# Avalanche’s Blog 开发约定

- 公开站使用 VuePress 2、Vue 3、Theme Hope 与 GitHub Pages。站点基路径为 `/Blog_Vuepress/`。内部链接用 `RouteLink`，静态资源请求用 `withBase`。
- 公开文章位于 `src/post/<课程>/`。保留 Markdown 文件路径、图片相对路径、标题锚点和已嵌入的 Vue 组件。批注定位依赖正文文本，章节工具放在正文容器之外。
- 站内编辑器位于 `src/.vuepress/platform/`。构建发布公开章节的编辑快照与学习助手检索索引。凭据、草稿、私人批注和科研文件不进入语料。
- 笔记编辑器通过 GitHub `/user` 验证 `pkc-www` 的账号编号和对应仓库权限。令牌只在编辑器会话内使用，任何公开写入之前都要重新验证。
- 公开知识助手位于 `src/.vuepress/platform/assistant/`。各浏览器使用自己的 IndexedDB 保存密钥和对话，浏览器在用户发送消息时直接调用填入的模型服务。不得把密钥、消息或工作区数据写入静态资源、URL 或 GitHub。
- 使用 `npm run pdf:import` 从本机原件生成带水印的 PDF 发布副本。清单位于 `src/.vuepress/platform/pdfs/catalog.json`，发布副本位于 `src/.vuepress/public/course-pdfs/`。构建校验课程章节、文件大小、校验值和产物路径。
- 使用 Node.js 22 或更高版本。提交前运行 `npm test`、`npm run docs:build`、`npm run verify:site`，并安装 Chromium 后运行 `npm run test:browser`。网络测试使用模拟模型和模拟 GitHub 写入。

公开功能的使用方式见 [笔记编辑与知识助手](docs/notes-and-assistant.md)。
