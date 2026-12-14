// 同一组件可以在多个章节以不同的初始条件出现。实验目录、课程计数和搜索共用此表。
const catalog = [
  {
    course: "自动控制原理",
    component: "ControlSecondOrderLab",
    title: "二阶系统阶跃响应",
    description: "改变阻尼比，在极点移动的同时观察超调量和调节时间。",
    parameters: ["阻尼比 ζ", "自然频率 ωₙ", "附加零点", "附加极点"],
    chapters: ["第3章-控制系统的时域分析"],
  },
  {
    course: "自动控制原理",
    component: "ControlRootLocusLab",
    title: "根轨迹与零极点",
    description: "给开环系统增加一个极点，找出闭环极点穿过虚轴时的增益。",
    parameters: ["开环增益 K′", "零极点配置"],
    chapters: ["第3章-控制系统的时域分析"],
  },
  {
    course: "自动控制原理",
    component: "ControlBodeNyquistLab",
    title: "伯德图与奈奎斯特图",
    description: "对比超前和滞后校正，读出幅值裕度与相角裕度的变化。",
    parameters: ["开环增益 K", "校正系数 α", "时间常数 T"],
    chapters: ["第4章-控制系统的频域分析"],
  },
  {
    course: "电力系统分析",
    component: "PsVoltageDropLab",
    title: "线路电压降落与功率耦合",
    description: "将感性负荷换成容性负荷，在相量图上观察末端电压何时超过首端电压。",
    parameters: ["末端有功 P₂", "末端无功 Q₂", "线路电抗 X", "阻抗比 R/X"],
    chapters: ["第6讲-简单电力系统潮流计算"],
  },
  {
    course: "电力系统分析",
    component: "PsPowerFlowLab",
    title: "两节点潮流计算",
    description: "提高线路电阻与电抗之比，比较极坐标牛顿法和 PQ 分解法的收敛速度。",
    parameters: ["节点类型", "有功负荷 P", "无功负荷 Q", "阻抗比 R/X"],
    chapters: ["第9讲-极坐标牛顿法与PQ分解法"],
  },
  {
    course: "电力系统分析",
    component: "PsVoltageReactiveLab",
    title: "无功平衡与电压调节",
    description: "提高励磁或投入并联电容，观察 Q–U 曲线交点如何移动。",
    parameters: ["电源电势 E", "无功负荷", "电容电纳", "系统电抗"],
    chapters: ["第10讲-无功功率与电压调节"],
  },
  {
    course: "电力系统分析",
    component: "PsFrequencyControlLab",
    title: "一次调频与二次调频",
    description: "模拟负荷突增，比较不同惯量下的频率最低点与二次调频后的稳态频差。",
    parameters: ["负荷阶跃", "惯性时间常数 H", "调频系数", "AGC 积分增益"],
    chapters: ["第11讲-有功功率与频率调节"],
  },
  {
    course: "电力系统分析",
    component: "PsEconomicDispatchLab",
    title: "经济调度与最优负荷分配",
    description: "从等微增率出发，比较出力限制和网损对两台机组负荷分配的影响。",
    parameters: ["总负荷", "出力约束", "网损系数"],
    chapters: ["第12讲-经济运行与最优负荷分配"],
  },
  {
    course: "电力电子基础",
    component: "PeRectifierLab",
    title: "二极管与晶闸管桥式整流",
    description: "对照单相桥与三相桥的换相波形，增大触发角，观察整流向逆变的过渡。",
    parameters: ["桥式拓扑", "触发角 α", "换相系数 x"],
    chapters: ["第2章-二极管整流电路", "第3章-晶闸管相控整流"],
    modes: [
      { label: "二极管整流", props: { phaseControlled: false, defaultAlpha: 0, defaultX: 0.15 } },
      { label: "晶闸管相控整流", props: { phaseControlled: true, defaultAlpha: 45, defaultX: 0.12 } },
    ],
  },
  {
    course: "电力电子基础",
    component: "PeDcDcLab",
    title: "DC-DC 变换器的导通模式",
    description: "切换 Buck、Boost 和 Buck-Boost，观察电感电流从连续到断续的临界状态。",
    parameters: ["占空比 D", "负载电阻 R", "电感 L"],
    chapters: ["第4章-DC-DC变换器"],
  },
  {
    course: "电力电子基础",
    component: "PePwmBridgeLab",
    title: "全桥双极性与单极性 PWM",
    description: "把调制比调到零，对比两种开关方式下的输出电压和电流纹波。",
    parameters: ["调制比 m"],
    chapters: ["第4章-DC-DC变换器"],
  },
  {
    course: "电机学",
    component: "EmTransformerLab",
    title: "变压器电压调整率与效率",
    description: "改变负载功率因数观察相量图，再用铁耗和铜耗找出效率最高的负载率。",
    parameters: ["负载率 β", "功率因数角 φ₂", "铁耗", "额定铜耗"],
    chapters: ["第2章-变压器"],
  },
  {
    course: "电机学",
    component: "EmRotatingFieldLab",
    title: "三相旋转磁场与绕组系数",
    description: "交换两相观察磁场反转，缩短线圈节距比较各次谐波的绕组系数。",
    parameters: ["相序", "电角度 ωt", "每极每相槽数 q", "节距比 y"],
    chapters: ["第3章-交流电机基础"],
  },
  {
    course: "电机学",
    component: "EmSyncMachineLab",
    title: "同步发电机功角特性与 V 形曲线",
    description: "保持有功功率不变，改变励磁，沿 V 形曲线找出电枢电流的最小值。",
    parameters: ["转子类型", "有功功率 P", "励磁电势 E₀"],
    chapters: ["第4章-同步电机"],
  },
  {
    course: "电机学",
    component: "EmInductionMotorLab",
    title: "感应电机转矩特性与变频调速",
    description: "对比降压与恒 V/f 调速，观察负载转矩增大时工作点如何移动。",
    parameters: ["转子电阻", "定子电压", "电源频率", "负载转矩"],
    chapters: ["第5章-感应电机"],
  },
  {
    course: "数字电子技术基础",
    component: "DeKmapLab",
    title: "四变量卡诺图化简与冒险检测",
    description: "点击方格切换 0/1/×，观察最简质蕴含项环绕圈、静态 1 冒险检测与共识冗余项消险。",
    parameters: ["最小项 Σm", "无关项 Σd", "共识冗余项"],
    chapters: ["第2章-逻辑代数基础"],
  },
  {
    course: "数字电子技术基础",
    component: "DeCmosInverterLab",
    title: "CMOS 反相器 VTC 与动态功耗",
    description: "扫描输入电压并调节电源电压与跨导比，观察电压传输特性、穿透电流尖峰、噪声容限与管态切换。",
    parameters: ["电源电压 VDD", "跨导比 βn/βp", "阈值电压 Vth", "负载电容 CL", "开关频率 f"],
    chapters: ["第3章-门电路"],
  },
  {
    course: "数字电子技术基础",
    component: "DeTimingPipelineLab",
    title: "同步静态时序分析与流水线",
    description: "引入时钟偏斜诊断建立/保持违例（验证降频无法修复保持违例），并对比 K 级流水线的吞吐率与延迟。",
    parameters: ["时钟周期 TCLK", "时钟偏斜 tskew", "建立/保持时间", "流水级数 K"],
    chapters: ["第6章-时序逻辑电路"],
  },
  {
    course: "数字电子技术基础",
    component: "De555TimerLab",
    title: "555 定时器多谐与单稳态波形",
    description: "在标准多谐、二极管调占空比与单稳态间切换，观察 RC 充放电指数波形与 1/3、2/3 Vcc 阈值轨。",
    parameters: ["电阻 R1", "电阻 R2", "定时电容 C", "电源电压 VCC"],
    chapters: ["第7章-脉冲波形的产生与整形"],
  },
  {
    course: "数字电子技术基础",
    component: "DeAdcDacLab",
    title: "SAR 逐次逼近 ADC 与量化误差",
    description: "逐拍步进观察从 MSB 到 LSB 的二分试探收敛过程，并对比中值四舍五入与舍尾量化的锯齿误差。",
    parameters: ["模拟输入 vI", "分辨率位数 n", "基准电压 VREF", "量化方式"],
    chapters: ["第8章-数模与模数转换器"],
  },
  {
    course: "模拟电子技术基础",
    component: "AeQPointLoadLineLab",
    title: "共射放大电路静态工作点与失真",
    description: "调节偏置电阻、负载与输入幅值，联动观察交直流负载线、静态工作点 Q 及截止/饱和削波失真波形。",
    parameters: ["电源电压 VCC", "偏置电阻 Rb", "集电极电阻 Rc", "负载电阻 RL", "放大系数 β"],
    chapters: ["第2章-基本放大电路"],
  },
  {
    course: "模拟电子技术基础",
    component: "AeBodeMillerLab",
    title: "单管放大电路波特图与密勒效应",
    description: "改变耦合电容、跨导与集电结电容 Cb'c，直观对比密勒倍增前后上限截止频率 fH 与增益带宽积。",
    parameters: ["等效内阻 Rs′", "跨导 gm", "交流负载 RL′", "耦合电容 C1", "集电结电容 Cb′c"],
    chapters: ["第4章-放大电路的频率响应"],
  },
  {
    course: "模拟电子技术基础",
    component: "AeFeedbackEstimatorLab",
    title: "负反馈组态变换与深度负反馈估算",
    description: "切换电压/电流与串联/并联四种组态，观察输入输出电阻按 (1+AF) 变换、带宽展宽与 1/F 估算误差。",
    parameters: ["反馈组态", "开环增益 A", "反馈系数 F", "开环电阻 Ri/Ro"],
    chapters: ["第5章-放大电路中的反馈"],
  },
  {
    course: "模拟电子技术基础",
    component: "AeOpAmpFilterLab",
    title: "二阶压控电压源有源滤波器",
    description: "调节通带增益 Aup 与 RC 参数，观察巴特沃斯最平响应、Q 值谐振尖峰以及 Aup≥3 时的自激边界。",
    parameters: ["通带增益 Aup", "滤波电阻 R", "滤波电容 C", "品质因数 Q"],
    chapters: ["第6章-信号的运算和处理"],
  },
  {
    course: "模拟电子技术基础",
    component: "AeSchmittWaveGenLab",
    title: "滞回比较器与非正弦波发生器",
    description: "切换对称矩形波、三角波发生器与占空比可调模式，实时观察滞回窗口平移、RC 充放电与双踪输出波形。",
    parameters: ["反馈电阻 R1/R2", "定时电阻 R", "定时电容 C", "偏置电压 UREF"],
    chapters: ["第7章-波形的发生和信号的转换"],
  },
];

export const labs = catalog.map((lab, index) => ({
  ...lab,
  id: lab.component,
  number: String(index + 1).padStart(2, "0"),
  chapters: lab.chapters.map((name) => {
    const path = `/post/${lab.course}/${name}.html`;
    return { path, label: name.split("-")[0], href: `${path}#${lab.component}` };
  }),
}));

// VuePress 生成的索引使用编码路径，模板中的 RouteLink 也可直接传中文路径。
export function labsForCourse(coursePath) {
  const path = decodeURI(coursePath);
  return labs.filter((lab) => path === `/post/${lab.course}/`);
}

export function labsForChapter(chapterPath) {
  const path = decodeURI(chapterPath);
  return labs.filter((lab) => lab.chapters.some((chapter) => chapter.path === path));
}

// slimsearch 只读取构建期的 Markdown 内容，无法看到 Vue 组件内部的文字。
export const labSearchTerms = [...new Set([
  "实验室", "交互实验", "实验", "仿真",
  // 中文整句默认只能按前缀匹配，拆出并列题名和常用术语。
  "阶跃响应", "超调量", "调节时间", "闭环极点", "波特图", "Bode", "Nyquist", "超前校正", "滞后校正",
  "电压降落", "潮流计算", "极坐标牛顿法", "牛顿法", "PQ 分解法", "无功功率", "网损", "等微增率",
  "整流", "桥式整流", "逆变", "直流变换器", "导通模式", "CCM", "DCM", "PWM", "电流纹波",
  "旋转磁场", "功角特性", "转矩特性", "异步电机", "电压调整率",
  "卡诺图", "静态 1 冒险", "CMOS", "VTC", "噪声容限", "静态时序分析", "STA", "流水线", "555 定时器", "多谐振荡器", "单稳态", "SAR", "ADC", "量化误差",
  "静态工作点", "Q 点", "负载线", "截止失真", "饱和失真", "密勒效应", "负反馈", "深度负反馈", "有源滤波器", "压控电压源", "Sallen-Key", "滞回比较器", "矩形波", "三角波",
  ...labs.flatMap((lab) => [
    lab.course, lab.title, ...lab.title.split("与"), lab.description, ...lab.parameters,
    ...(lab.modes ?? []).map((mode) => mode.label),
  ]),
])];
