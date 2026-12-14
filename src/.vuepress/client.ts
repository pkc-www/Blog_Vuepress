import { defineClientConfig } from "vuepress/client";
import { defineAsyncComponent } from "vue";
import NoteActions from "./platform/catalog/NoteActions.vue";

import AeBodeMillerLab from "./components/AeBodeMillerLab.vue";
import AeFeedbackEstimatorLab from "./components/AeFeedbackEstimatorLab.vue";
import AeOpAmpFilterLab from "./components/AeOpAmpFilterLab.vue";
import AeQPointLoadLineLab from "./components/AeQPointLoadLineLab.vue";
import AeSchmittWaveGenLab from "./components/AeSchmittWaveGenLab.vue";
import AnnotationLayer from "./components/AnnotationLayer.vue";
import AnnotationReview from "./components/AnnotationReview.vue";
import ControlBodeNyquistLab from "./components/ControlBodeNyquistLab.vue";
import ControlRootLocusLab from "./components/ControlRootLocusLab.vue";
import ControlSecondOrderLab from "./components/ControlSecondOrderLab.vue";
import De555TimerLab from "./components/De555TimerLab.vue";
import DeAdcDacLab from "./components/DeAdcDacLab.vue";
import DeCmosInverterLab from "./components/DeCmosInverterLab.vue";
import DeKmapLab from "./components/DeKmapLab.vue";
import DeTimingPipelineLab from "./components/DeTimingPipelineLab.vue";
import EmInductionMotorLab from "./components/EmInductionMotorLab.vue";
import EmRotatingFieldLab from "./components/EmRotatingFieldLab.vue";
import EmSyncMachineLab from "./components/EmSyncMachineLab.vue";
import EmTransformerLab from "./components/EmTransformerLab.vue";
import PageLead from "./components/PageLead.vue";
import PeDcDcLab from "./components/PeDcDcLab.vue";
import PePwmBridgeLab from "./components/PePwmBridgeLab.vue";
import PeRectifierLab from "./components/PeRectifierLab.vue";
import PostIndex from "./components/PostIndex.vue";
import PsEconomicDispatchLab from "./components/PsEconomicDispatchLab.vue";
import PsFrequencyControlLab from "./components/PsFrequencyControlLab.vue";
import PsPowerFlowLab from "./components/PsPowerFlowLab.vue";
import PsVoltageDropLab from "./components/PsVoltageDropLab.vue";
import PsVoltageReactiveLab from "./components/PsVoltageReactiveLab.vue";
import ReadingControls from "./components/ReadingControls.vue";
import HomeBlog from "./layouts/HomeBlog.vue";
import EditionLinks from "./components/EditionLinks.vue";
import EditionTools from "./components/EditionTools.vue";
import { withLabFocus } from "./components/withLabFocus.js";

// 字体：自托管，按 unicode-range 分片，浏览器只下载页面用到的字
import "@fontsource-variable/inter/index.css";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/400-italic.css";
import "@fontsource/source-serif-4/600.css";
import "@fontsource/source-serif-4/700.css";
import "@fontsource/noto-serif-sc/400.css";
import "@fontsource/noto-serif-sc/700.css";
import "@fontsource/jetbrains-mono/200.css";
import "@fontsource/jetbrains-mono/300.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
// 展示字体：只用于站点名（Playfair Display，仅 latin 700 / 900）
// 和首页大标题、博主名（Noto Serif Display 可变字体，带 wdth 轴，可以压窄到 62.5%）
import "@fontsource/playfair-display/latin-700.css";
import "@fontsource/playfair-display/latin-900.css";
import "@fontsource-variable/noto-serif-display/wdth.css";
import "@fontsource-variable/noto-serif-display/wdth-italic.css";

import "./styles/home.scss";
import "./styles/motion.scss";

export default defineClientConfig({
  enhance({ app }) {
    app.component("EditionLinks", EditionLinks);
    app.component("EditionTools", EditionTools);
    app.component("PostIndex", PostIndex);
    // 批注复习页（src/review/README.md）
    app.component("AnnotationReview", AnnotationReview);
    app.component("NoteTools", defineAsyncComponent(() => import("./platform/NoteTools.vue")));
    app.component("BlogAssistant", defineAsyncComponent(() => import("./platform/assistant/BlogAssistant.vue")));
    app.component("PdfLibrary", defineAsyncComponent(() => import("./platform/pdfs/PdfLibrary.vue")));
    const experiments = {
      AeQPointLoadLineLab, AeBodeMillerLab, AeFeedbackEstimatorLab, AeOpAmpFilterLab, AeSchmittWaveGenLab,
      ControlSecondOrderLab, ControlRootLocusLab, ControlBodeNyquistLab,
      DeKmapLab, DeCmosInverterLab, DeTimingPipelineLab, De555TimerLab, DeAdcDacLab,
      PeRectifierLab, PeDcDcLab, PePwmBridgeLab,
      PsVoltageDropLab, PsPowerFlowLab, PsVoltageReactiveLab, PsFrequencyControlLab, PsEconomicDispatchLab,
      EmTransformerLab, EmRotatingFieldLab, EmSyncMachineLab, EmInductionMotorLab,
    };
    for (const [name, component] of Object.entries(experiments)) {
      app.component(name, withLabFocus(component, name));
    }
  },

  // 首页单独编排，标签和分类仍交给原主题。
  layouts: { Blog: HomeBlog },

  // 文章页：批注层（划词高亮、旁注、批注栏）、阅读控件（左侧栏收放、此页内容面板）和标题下的摘要
  rootComponents: [AnnotationLayer, ReadingControls, PageLead, NoteActions],
});
