import type { App, Page, Plugin } from "vuepress/core";

// 构建时汇总 src/post/<课程>/ 下的笔记，生成 @temp/post-index.js 供总览页 <PostIndex /> 使用

// 这些标签太泛，不作为课程分类显示
const GENERIC_TAGS = ["课程笔记", "习题", "中英双语", "英文"];

// 课程辅助色的色相（oklch 的 h），按课程顺序依次分配；README frontmatter 里写 hue 可单独指定
const HUES = [248, 178, 33, 86, 223, 356, 275, 150, 55, 246];

// 封底短介供书架和总目录共用。新课程默认显示 README 的首段。
export const BLURBS: Record<string, string> = {
  复变函数: "从复平面上的解析函数出发，理解复积分、级数展开与留数计算。",
  信号与系统: "从时域卷积到频域分析，用傅里叶、拉普拉斯与 Z 变换描述连续和离散系统。",
  电磁场: "从静电场、恒定电流场和恒定磁场，走向时变电磁场与准静态场。",
  数字电子技术基础: "从数制与信息编码入手，用逻辑代数分析和设计组合电路与时序电路。",
  电机学: "从磁路和电磁感应出发，分析变压器、同步电机、感应电机与直流电机。",
  电力系统分析: "建立电网稳态与暂态模型，计算潮流与短路故障，分析电压、频率调节与静态稳定。",
  电力电子基础: "从功率器件到整流桥，分析二极管整流、晶闸管相控整流与直流变换。",
  电力电子进阶: "从 Buck 和 Boost 到双有源桥，结合 MATLAB 仿真研究隔离变换与移相控制。",
  热力学与传热学: "从热力学基本定律推导理想气体和水蒸气的性质，分析实际动力循环。",
  自动控制原理: "从传递函数到系统校正，用阶跃响应、根轨迹和频率特性判断系统的动态表现。",
};

const toDate = (value: unknown): string | null => {
  if (!value) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

// README 正文第一段作为课程简介
const firstParagraph = (content: string): string =>
  content
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !/^[#<\-*>|!\[]/.test(line)) ?? "";

// “第2章 连续时间系统的时域分析” → { no: "2", name: "连续时间系统的时域分析" }
// “暂态01 电力系统暂态基础与同步发电机电磁暂态” → { no: "暂态01", name: "电力系统暂态基础与同步发电机电磁暂态" }
export const splitTitle = (title: string): { no: string | null; name: string } => {
  const lecture = title.match(/^第\s*([\d\-–]+)\s*[章讲节]\s*/);
  const transient = !lecture ? title.match(/^(暂态)\s*([\d\-–]+)\s*[讲章]?\s*/) : null;
  const match = lecture ?? transient;
  const name = match ? title.slice(match[0].length) : title;
  // 中英并列的标题只保留中文部分，如“变压器 Transformers” → “变压器”
  const short = name.match(/^(.*[\u4e00-\u9fa5）)])\s+[A-Za-z][\w\s,&-]*$/)?.[1] ?? name;
  const no = lecture
    ? lecture[1]
    : transient
      ? `${transient[1]}${transient[2].padStart(2, "0")}`
      : null;
  return { no, name: short };
};

const buildIndex = (pages: Page[]) => {
  const courses = new Map<string, any>();
  const getCourse = (dir: string) => {
    if (!courses.has(dir))
      courses.set(dir, { title: dir, path: `/post/${dir}/`, desc: "", order: 99, chapters: [] });
    return courses.get(dir);
  };

  for (const page of pages) {
    const match = decodeURI(page.path).match(/^\/post\/([^/]+)\/(.*)$/);
    if (!match) continue;
    const [, dir, rest] = match;
    const course = getCourse(dir);
    const fm = page.frontmatter as Record<string, any>;

    if (rest === "") {
      course.title = page.title || dir;
      course.path = page.path;
      course.order = fm.dir?.order ?? 99;
      course.desc = BLURBS[dir] || firstParagraph(page.content) || fm.description || "";
      course.hue = fm.hue ?? null;
    } else {
      course.chapters.push({
        ...splitTitle(page.title),
        title: page.title,
        path: page.path,
        desc: fm.description ?? "",
        order: fm.order ?? 99,
        date: toDate(fm.date),
        tags: fm.tag ?? [],
        words: (page.data as any).readingTime?.words ?? 0,
      });
    }
  }

  return [...courses.values()]
    .map((course) => {
      const chapters = course.chapters.sort(
        (a: any, b: any) => a.order - b.order || a.title.localeCompare(b.title, "zh"),
      );
      const tags = chapters.flatMap((c: any) => c.tags);
      return {
        ...course,
        chapters: chapters.map(({ tags: _, ...c }: any) => c),
        tag: tags.find((t: string) => !GENERIC_TAGS.includes(t)) ?? null,
        words: chapters.reduce((sum: number, c: any) => sum + c.words, 0),
        updated: chapters.map((c: any) => c.date).filter(Boolean).sort().pop() ?? null,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map((course, index) => ({ ...course, hue: course.hue ?? HUES[index % HUES.length] }));
};

export const postIndexPlugin = (): Plugin => ({
  name: "post-index",
  onPrepared: async (app: App) => {
    await app.writeTemp(
      "post-index.js",
      `export default ${JSON.stringify(buildIndex(app.pages))};\n`,
    );
  },
});
