import { navbar } from "vuepress-theme-hope";

export default navbar([
  "/",
  {
    text: "博文大全",
    icon: "book",
    link: "/post/",
  },
  { text: "笔记编辑", link: "/notes/editor.html" },
  { text: "知识助手", link: "/notes/ask.html" },
]);
