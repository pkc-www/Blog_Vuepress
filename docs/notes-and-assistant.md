# 笔记编辑与知识助手

公开站导航提供「笔记编辑」和「知识助手」。

## 站内笔记编辑

编辑器仅向 `pkc-www` 开放。用该账号的 GitHub 个人访问令牌解锁，再选择已有文章或在已有课程内新建笔记。段落模式可点击排版后的内容修改，全文源码适合调整 YAML、长公式或 Vue 组件。支持 KaTeX、Mermaid 与粘贴 PNG、JPEG、GIF、WebP 图片。草稿和粘贴附件存于当前浏览器的 IndexedDB，可导出 Markdown 或带附件的 ZIP。

使用限于 Blog_Vuepress 仓库且具有 Contents 读写权限的 GitHub 细粒度令牌。令牌只在本次编辑器会话内使用。同步前会重新核对身份和草稿基线，正文与引用的粘贴图片进入同一 Git 提交。若分支在提交期间变化，草稿会保留供手工合并。启用分支保护时可导出后通过 PR 提交。 [GitHub 个人访问令牌](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

## 公开 AI 检索与学习助手

打开博客导航的「知识助手」，填写模型服务的完整 POST 接口地址、模型名和自己的 API 密钥，再选择 Chat Completions 或 Responses 格式。助手按原路径请求接口。模型服务必须允许博客来源发起跨域请求，预检响应需允许 `POST` 和 `Authorization`、`Content-Type` 请求头。

模型配置与历史存在浏览器的 IndexedDB，在同一设备、浏览器配置文件和站点下可继续使用。换设备、换浏览器或换站点需重新配置。请求由浏览器直接发至所选模型服务，消息、最近的对话以及当次引用的资料会随请求发送。配置中可清除保存的密钥，历史列表旁可删除单条对话。公开助手仅检索公开课程笔记。

双方消息支持 Markdown 和 KaTeX，常用语法为行内 `$...$` 和独立的 `$$...$$`。可直接提问、手动检索并附上课程引文，也可粘贴所选片段后自由追问。

## PDF 资料库

在导航打开「PDF 资料库」，可以按课程、类型或标题筛选。博文大全的课程卡片、课程页和相关章节提供对应 PDF 的直达链接。阅读器支持页码跳转、缩略图、缩放和打印。带有文本层的 PDF 也可以全文查找。

从仓库目录安装一次 PDF 导入依赖，再用一条命令导入可公开的原件。

```powershell
python -m pip install -r scripts/requirements-pdf.txt
npm run pdf:import -- 'D:\Notes\信号与系统.pdf' --id signals-and-systems --course 信号与系统 --title 信号与系统手写笔记
```

导入器会在每页页脚加水印。发布版超过 95 MiB 时，先尝试保留分辨率压缩插图，再按需将体积最大的纯手写页转成 300 DPI 图像。生成的 PDF 和校验值会写入公开目录及清单，原件保存在自己的目录。`--type slides` 用于课件。`--chapter` 可指定 `/post/课程/章节.html` 路径。省略时，资料关联整门课。

提交时只把 `src/.vuepress/public/course-pdfs/` 里的带水印版本及 `src/.vuepress/platform/pdfs/catalog.json` 加入 Git。仓库默认忽略 PDF，可用 `git add -f -- src/.vuepress/public/course-pdfs/signals-and-systems.pdf` 加入指定发布版。推送到 `main` 后，现有 GitHub Actions 会核对文件大小和校验值，再发布静态站。
