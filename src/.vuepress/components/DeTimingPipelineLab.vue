<script setup lang="ts">
import { computed, ref } from "vue";

type LabMode = "sta" | "pipeline";
const mode = ref<LabMode>("sta");

// STA parameters (ns)
const tClk = ref(20);
const tSkew = ref(0); // t_CLK2 - t_CLK1 (positive = capture edge arrives later)
const tPcq = ref(8);
const tCcq = ref(3);
const tSetup = ref(5);
const tHold = ref(3);
const tPd = ref(6);
const tCd = ref(2);

// Pipeline parameters (ns)
const stageF = ref(12);
const stageG = ref(10);
const stageH = ref(8);
const pipeStages = ref<1 | 2 | 3>(3);
const regOverhead = ref(2.5); // t_pcq + t_setup per register

interface StaPreset {
  label: string;
  tClk: number;
  tSkew: number;
  tPcq: number;
  tCcq: number;
  tSetup: number;
  tHold: number;
  tPd: number;
  tCd: number;
}

const staPresets: StaPreset[] = [
  { label: "清华例题基准 (Tmin=19ns)", tClk: 20, tSkew: 0, tPcq: 8, tCcq: 3, tSetup: 5, tHold: 3, tPd: 6, tCd: 2 },
  { label: "建立时间违例（频率过高）", tClk: 16, tSkew: 0, tPcq: 8, tCcq: 3, tSetup: 5, tHold: 3, tPd: 6, tCd: 2 },
  { label: "保持时间违例（正向偏斜过大！）", tClk: 28, tSkew: 4, tPcq: 8, tCcq: 3, tSetup: 5, tHold: 3, tPd: 6, tCd: 2 },
  { label: "负向偏斜压榨建立时间", tClk: 20, tSkew: -3, tPcq: 8, tCcq: 3, tSetup: 5, tHold: 3, tPd: 6, tCd: 2 },
];

const applyStaPreset = (p: StaPreset): void => {
  mode.value = "sta";
  tClk.value = p.tClk;
  tSkew.value = p.tSkew;
  tPcq.value = p.tPcq;
  tCcq.value = p.tCcq;
  tSetup.value = p.tSetup;
  tHold.value = p.tHold;
  tPd.value = p.tPd;
  tCd.value = p.tCd;
};

// Keep tCd <= tPd and tCcq <= tPcq physically consistent
const tCdEff = computed(() => Math.min(tCd.value, tPd.value));
const tCcqEff = computed(() => Math.min(tCcq.value, tPcq.value));

const sta = computed(() => {
  const earlyD2 = tCcqEff.value + tCdEff.value;
  const lateD2 = tPcq.value + tPd.value;
  const captureEdge0 = tSkew.value;
  const captureEdge1 = tClk.value + tSkew.value;
  const setupDeadline = captureEdge1 - tSetup.value;
  const holdDeadline = captureEdge0 + tHold.value;

  const setupSlack = setupDeadline - lateD2;
  const holdSlack = earlyD2 - holdDeadline;
  const tMin = lateD2 + tSetup.value - tSkew.value;
  const fMaxMhz = tMin > 0 ? 1000 / tMin : 0;

  return {
    earlyD2,
    lateD2,
    captureEdge0,
    captureEdge1,
    setupDeadline,
    holdDeadline,
    setupSlack,
    holdSlack,
    tMin,
    fMaxMhz,
    setupOk: setupSlack >= -1e-6,
    holdOk: holdSlack >= -1e-6,
  };
});

// STA Timing SVG coordinates
const TW = 620;
const TH = 228;
const tSpan = computed(() => {
  const maxT = Math.max(tClk.value + Math.max(0, tSkew.value) + 8, sta.value.lateD2 + 8, 28);
  return { t0: -5, t1: maxT };
});
const tx = (t: number): number => {
  const { t0, t1 } = tSpan.value;
  return 66 + ((t - t0) / (t1 - t0)) * (TW - 82);
};

// Square wave clock path for CLK starting rising edge at offset with period P
const clkPath = (offset: number, period: number, yHi: number, yLo: number): string => {
  const { t0, t1 } = tSpan.value;
  const half = period / 2;
  const startK = Math.floor((t0 - offset) / period) - 1;
  const endK = Math.ceil((t1 - offset) / period) + 1;
  const pts: string[] = [];
  let prevX = tx(t0);
  // Determine initial level at t0
  const phase0 = (((t0 - offset) % period) + period) % period;
  const initY = phase0 < half ? yHi : yLo;
  pts.push(`M${prevX.toFixed(1)},${initY}`);
  for (let k = startK; k <= endK; k++) {
    const rise = offset + k * period;
    const fall = rise + half;
    if (rise > t0 && rise < t1) {
      const rx = tx(rise);
      pts.push(`L${rx.toFixed(1)},${yLo}`, `L${rx.toFixed(1)},${yHi}`);
      prevX = rx;
    }
    if (fall > t0 && fall < t1) {
      const fx = tx(fall);
      pts.push(`L${fx.toFixed(1)},${yHi}`, `L${fx.toFixed(1)},${yLo}`);
      prevX = fx;
    }
  }
  const endPhase = (((t1 - offset) % period) + period) % period;
  pts.push(`L${tx(t1).toFixed(1)},${endPhase < half ? yHi : yLo}`);
  return pts.join(" ");
};

// Pipeline computations
const pipe = computed(() => {
  const F = stageF.value;
  const G = stageG.value;
  const H = stageH.value;
  const reg = regOverhead.value;

  let groups: { name: string; delay: number }[] = [];
  if (pipeStages.value === 1) {
    groups = [{ name: "F + G + H", delay: F + G + H }];
  } else if (pipeStages.value === 2) {
    // Optimal 2-stage cut: compare (F | G+H) vs (F+G | H)
    if (Math.max(F, G + H) <= Math.max(F + G, H)) {
      groups = [
        { name: "Stage 1: F", delay: F },
        { name: "Stage 2: G+H", delay: G + H },
      ];
    } else {
      groups = [
        { name: "Stage 1: F+G", delay: F + G },
        { name: "Stage 2: H", delay: H },
      ];
    }
  } else {
    groups = [
      { name: "Stage 1: F", delay: F },
      { name: "Stage 2: G", delay: G },
      { name: "Stage 3: H", delay: H },
    ];
  }

  const maxComb = Math.max(...groups.map((g) => g.delay));
  const tMin = maxComb + reg;
  const throughput = 1000 / tMin; // MHz (M ops/s)
  const latency = pipeStages.value * tMin;
  const baseT = F + G + H + reg;
  const speedup = baseT / tMin;
  return { groups, maxComb, tMin, throughput, latency, speedup, baseT };
});

const statusBadge = computed(() => {
  if (mode.value === "pipeline") {
    return { text: `${pipeStages.value} 级流水 · 吞吐提速 ${pipe.value.speedup.toFixed(2)}×`, cls: "is-ok" };
  }
  if (!sta.value.holdOk && !sta.value.setupOk) return { text: "建立 & 保持双违例", cls: "is-bad" };
  if (!sta.value.holdOk) return { text: "保持时间违例（降频无效！）", cls: "is-bad" };
  if (!sta.value.setupOk) return { text: "建立时间违例（需增大 T_CLK）", cls: "is-warn" };
  return { text: "时序收敛 PASS", cls: "is-ok" };
});
</script>

<template>
  <div class="de-lab">
    <div class="de-head">
      <div>
        <span class="de-badge">交互实验 · INTERACTIVE LAB</span>
        <h4 class="de-title">单时钟同步静态时序分析（STA）与流水线实验室</h4>
      </div>
      <span class="de-status" :class="statusBadge.cls">{{ statusBadge.text }}</span>
    </div>

    <div class="de-presets">
      <button type="button" class="de-chip" :class="{ 'is-active': mode === 'sta' }" @click="mode = 'sta'">
        单级同步 STA 波形
      </button>
      <button type="button" class="de-chip" :class="{ 'is-active': mode === 'pipeline' }" @click="mode = 'pipeline'">
        K 级流水线时空图
      </button>
      <template v-if="mode === 'sta'">
        <button
          v-for="p in staPresets"
          :key="p.label"
          type="button"
          class="de-chip"
          @click="applyStaPreset(p)"
        >
          {{ p.label }}
        </button>
      </template>
      <template v-else>
        <button type="button" class="de-chip" :class="{ 'is-active': pipeStages === 1 }" @click="pipeStages = 1">
          K = 1（未流水）
        </button>
        <button type="button" class="de-chip" :class="{ 'is-active': pipeStages === 2 }" @click="pipeStages = 2">
          K = 2（最优2级切分）
        </button>
        <button type="button" class="de-chip" :class="{ 'is-active': pipeStages === 3 }" @click="pipeStages = 3">
          K = 3（3级流水）
        </button>
      </template>
    </div>

    <!-- STA Mode -->
    <template v-if="mode === 'sta'">
      <div class="de-controls">
        <label class="de-slider">
          <span class="de-slider-row">
            <span>时钟周期 T<sub>CLK</sub></span>
            <strong>{{ tClk }} ns ({{ (1000 / tClk).toFixed(1) }} MHz)</strong>
          </span>
          <input v-model.number="tClk" type="range" min="10" max="36" step="0.5" />
        </label>

        <label class="de-slider">
          <span class="de-slider-row">
            <span>时钟偏斜 t<sub>skew</sub> (CLK2 − CLK1)</span>
            <strong>{{ tSkew >= 0 ? "+" : "" }}{{ tSkew.toFixed(1) }} ns</strong>
          </span>
          <input v-model.number="tSkew" type="range" min="-4" max="7" step="0.5" />
        </label>

        <label class="de-slider">
          <span class="de-slider-row">
            <span>组合最慢路径 t<sub>pd</sub> / 最快 t<sub>cd</sub></span>
            <strong>{{ tPd }} / {{ tCdEff }} ns</strong>
          </span>
          <div class="dual-range">
            <input v-model.number="tPd" type="range" min="2" max="16" step="0.5" title="t_pd (ns)" />
            <input v-model.number="tCd" type="range" min="0" max="10" step="0.5" title="t_cd (ns)" />
          </div>
        </label>

        <label class="de-slider">
          <span class="de-slider-row">
            <span>触发器 t<sub>pcq</sub> / t<sub>ccq</sub></span>
            <strong>{{ tPcq }} / {{ tCcqEff }} ns</strong>
          </span>
          <div class="dual-range">
            <input v-model.number="tPcq" type="range" min="2" max="12" step="0.5" title="t_pcq (ns)" />
            <input v-model.number="tCcq" type="range" min="1" max="8" step="0.5" title="t_ccq (ns)" />
          </div>
        </label>

        <label class="de-slider">
          <span class="de-slider-row">
            <span>建立时间 t<sub>setup</sub></span>
            <strong>{{ tSetup }} ns</strong>
          </span>
          <input v-model.number="tSetup" type="range" min="1" max="8" step="0.5" />
        </label>

        <label class="de-slider">
          <span class="de-slider-row">
            <span>保持时间 t<sub>hold</sub></span>
            <strong>{{ tHold }} ns</strong>
          </span>
          <input v-model.number="tHold" type="range" min="1" max="8" step="0.5" />
        </label>
      </div>

      <div class="de-panel">
        <div class="de-panel-label">
          FF1 → 组合逻辑 → FF2 同步时序波形（红色阴影为捕获沿前后的 Setup / Hold 禁变窗口）
        </div>
        <svg :viewBox="`0 0 ${TW} ${TH}`" class="de-svg">
          <!-- Hold Keep-out zone after CLK2 edge 0 -->
          <rect
            :x="tx(sta.captureEdge0)"
            y="14"
            :width="Math.max(2, tx(sta.holdDeadline) - tx(sta.captureEdge0))"
            height="190"
            class="svg-hold-zone"
            :class="{ 'is-fail': !sta.holdOk }"
          />
          <!-- Setup Keep-out zone before CLK2 edge 1 -->
          <rect
            :x="tx(sta.setupDeadline)"
            y="14"
            :width="Math.max(2, tx(sta.captureEdge1) - tx(sta.setupDeadline))"
            height="190"
            class="svg-setup-zone"
            :class="{ 'is-fail': !sta.setupOk }"
          />

          <!-- Launch edge 0 vertical guide -->
          <line :x1="tx(0)" y1="14" :x2="tx(0)" y2="204" class="svg-clk1-guide" />
          <!-- Capture edges vertical guides -->
          <line :x1="tx(sta.captureEdge0)" y1="14" :x2="tx(sta.captureEdge0)" y2="204" class="svg-clk2-guide" />
          <line :x1="tx(sta.captureEdge1)" y1="14" :x2="tx(sta.captureEdge1)" y2="204" class="svg-clk2-guide" />

          <!-- Track 1: CLK1 -->
          <text x="8" y="42" class="svg-lbl">CLK1</text>
          <path :d="clkPath(0, tClk, 24, 50)" fill="none" class="svg-clk1" />

          <!-- Track 2: CLK2 (shifted by tSkew) -->
          <text x="8" y="88" class="svg-lbl">CLK2</text>
          <path :d="clkPath(tSkew, tClk, 70, 96)" fill="none" class="svg-clk2" />

          <!-- Track 3: Q1 -->
          <text x="8" y="136" class="svg-lbl">Q1</text>
          <rect :x="tx(-5)" y="118" :width="Math.max(0, tx(tCcqEff) - tx(-5))" height="24" class="svg-old" />
          <rect :x="tx(tCcqEff)" y="118" :width="Math.max(2, tx(tPcq) - tx(tCcqEff))" height="24" class="svg-trans" />
          <rect :x="tx(tPcq)" y="118" :width="Math.max(0, tx(tSpan.t1) - tx(tPcq))" height="24" class="svg-new" />
          <text :x="(tx(tCcqEff) + tx(tPcq)) / 2" y="134" class="svg-in" text-anchor="middle">变</text>

          <!-- Track 4: D2 -->
          <text x="8" y="184" class="svg-lbl">D2</text>
          <rect :x="tx(-5)" y="166" :width="Math.max(0, tx(sta.earlyD2) - tx(-5))" height="24" class="svg-old" />
          <rect
            :x="tx(sta.earlyD2)"
            y="166"
            :width="Math.max(2, tx(sta.lateD2) - tx(sta.earlyD2))"
            height="24"
            class="svg-trans"
            :class="{ 'is-fail': !sta.holdOk || !sta.setupOk }"
          />
          <rect :x="tx(sta.lateD2)" y="166" :width="Math.max(0, tx(tSpan.t1) - tx(sta.lateD2))" height="24" class="svg-new" />
          <text :x="(tx(sta.earlyD2) + tx(sta.lateD2)) / 2" y="182" class="svg-in" text-anchor="middle">
            不定窗口
          </text>

          <!-- Annotations -->
          <text :x="tx(0)" y="218" class="svg-tick" text-anchor="middle">0ns</text>
          <text :x="tx(sta.earlyD2)" y="205" class="svg-tick-g" text-anchor="middle">
            t_early={{ sta.earlyD2.toFixed(1) }}
          </text>
          <text :x="tx(sta.lateD2)" y="161" class="svg-tick-b" text-anchor="middle">
            t_late={{ sta.lateD2.toFixed(1) }}
          </text>
          <text :x="tx(sta.captureEdge1)" y="218" class="svg-tick-r" text-anchor="middle">
            CLK2({{ sta.captureEdge1.toFixed(1) }}ns)
          </text>
          <text :x="(tx(sta.captureEdge0) + tx(sta.holdDeadline)) / 2" y="12" class="svg-zone-lbl" text-anchor="middle">
            Hold
          </text>
          <text :x="(tx(sta.setupDeadline) + tx(sta.captureEdge1)) / 2" y="12" class="svg-zone-lbl" text-anchor="middle">
            Setup
          </text>
        </svg>

        <p v-if="!sta.holdOk" class="sta-warn">
          <strong>关键结论：</strong>保持时间裕量为负（<code>{{ sta.holdSlack.toFixed(1) }} ns</code>），说明新数据在捕获沿后
          <code>t_hold</code> 尚未结束时就冲掉了旧数据！注意公式 <code>t_ccq + t_cd ≥ t_hold + t_skew</code> 与
          <code>T_CLK</code> 无关——<strong>降低时钟频率永远无法修复保持时间违例</strong>，必须增大最短路径延迟（插缓冲器）或减小正向偏斜。
        </p>
      </div>

      <div class="de-metrics">
        <div class="de-metric">
          <span>建立时间裕量 Setup Slack</span>
          <strong :class="sta.setupOk ? 'c-ok' : 'c-bad'">
            {{ sta.setupSlack >= 0 ? "+" : "" }}{{ sta.setupSlack.toFixed(1) }} ns
          </strong>
        </div>
        <div class="de-metric">
          <span>保持时间裕量 Hold Slack</span>
          <strong :class="sta.holdOk ? 'c-ok' : 'c-bad'">
            {{ sta.holdSlack >= 0 ? "+" : "" }}{{ sta.holdSlack.toFixed(1) }} ns
          </strong>
        </div>
        <div class="de-metric">
          <span>最小允许周期 T<sub>min</sub></span>
          <strong>{{ sta.tMin.toFixed(1) }} ns</strong>
        </div>
        <div class="de-metric">
          <span>最高工作频率 f<sub>max</sub></span>
          <strong>{{ sta.fMaxMhz.toFixed(1) }} MHz</strong>
        </div>
      </div>
    </template>

    <!-- Pipeline Mode -->
    <template v-else>
      <div class="de-controls">
        <label class="de-slider">
          <span class="de-slider-row">
            <span>模块 F 延迟</span>
            <strong>{{ stageF }} ns</strong>
          </span>
          <input v-model.number="stageF" type="range" min="4" max="20" step="1" />
        </label>
        <label class="de-slider">
          <span class="de-slider-row">
            <span>模块 G 延迟</span>
            <strong>{{ stageG }} ns</strong>
          </span>
          <input v-model.number="stageG" type="range" min="4" max="20" step="1" />
        </label>
        <label class="de-slider">
          <span class="de-slider-row">
            <span>模块 H 延迟</span>
            <strong>{{ stageH }} ns</strong>
          </span>
          <input v-model.number="stageH" type="range" min="4" max="20" step="1" />
        </label>
      </div>

      <div class="de-panel">
        <div class="de-panel-label">
          良构 {{ pipeStages }} 级流水线时空甘特图（每拍周期 T<sub>CLK</sub> = max(级延迟) + t<sub>reg</sub> = {{ pipe.tMin.toFixed(1) }} ns）
        </div>
        <svg viewBox="0 0 620 176" class="de-svg">
          <template v-for="(grp, row) in pipe.groups" :key="grp.name">
            <text x="8" :y="48 + row * 42" class="svg-lbl">{{ grp.name }} ({{ grp.delay }}ns)</text>
            <template v-for="task in 4" :key="task">
              <g>
                <rect
                  :x="128 + (task - 1 + row) * 76"
                  :y="28 + row * 42"
                  width="70"
                  height="28"
                  rx="3"
                  :class="['pipe-t1', 'pipe-t2', 'pipe-t3', 'pipe-t4'][task - 1]"
                />
                <text :x="128 + (task - 1 + row) * 76 + 35" :y="46 + row * 42" class="pipe-txt" text-anchor="middle">
                  任务 {{ task }}
                </text>
              </g>
            </template>
          </template>
          <!-- Cycle ticks -->
          <line x1="128" y1="154" x2="604" y2="154" class="svg-axis" />
          <text
            v-for="cyc in 6"
            :key="cyc"
            :x="128 + (cyc - 1) * 76 + 35"
            y="169"
            class="svg-tick"
            text-anchor="middle"
          >
            Cycle {{ cyc }}
          </text>
        </svg>
      </div>

      <div class="de-metrics">
        <div class="de-metric">
          <span>流水后最小周期 T<sub>CLK</sub></span>
          <strong>{{ pipe.tMin.toFixed(1) }} ns</strong>
        </div>
        <div class="de-metric">
          <span>系统吞吐率 Throughput</span>
          <strong class="c-ok">{{ pipe.throughput.toFixed(1) }} M ops/s</strong>
        </div>
        <div class="de-metric">
          <span>单任务延迟 Latency</span>
          <strong>{{ pipe.latency.toFixed(1) }} ns</strong>
        </div>
        <div class="de-metric">
          <span>相对未流水提速比</span>
          <strong class="c-ok">{{ pipe.speedup.toFixed(2) }}×</strong>
        </div>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.de-lab {
  margin: 1.5rem 0;
  padding: 1.15rem 1.25rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);
  font-size: 0.92rem;
  line-height: 1.5;
}

.de-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.8rem;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid var(--vp-c-divider);
}

.de-badge {
  display: inline-block;
  color: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.de-title {
  margin: 0.15rem 0 0 !important;
  color: var(--ink);
  font-size: 1.04rem;
  font-weight: 700;
}

.de-status {
  padding: 0.2rem 0.62rem;
  border-radius: var(--r, 2px);
  font-family: var(--vp-font-mono);
  font-size: 0.76rem;
  font-weight: 600;

  &.is-ok {
    border: 1px solid #1e7a56;
    background: rgb(30 122 86 / 12%);
    color: #1e7a56;
  }

  &.is-warn {
    border: 1px solid #c27803;
    background: rgb(194 120 3 / 12%);
    color: #c27803;
  }

  &.is-bad {
    border: 1px solid #c83e37;
    background: rgb(200 62 55 / 14%);
    color: #c83e37;
  }
}

.de-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.38rem;
  margin-bottom: 0.8rem;
}

.de-chip {
  padding: 0.24rem 0.58rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
  color: var(--vp-c-text);
  font-size: 0.79rem;
  cursor: pointer;

  &.is-active,
  &:hover {
    border-color: var(--vp-c-accent);
    background: var(--vp-c-accent-soft);
    color: var(--vp-c-accent);
    font-weight: 600;
  }
}

.de-controls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem 1rem;
  margin-bottom: 0.85rem;
}

.de-slider {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.de-slider-row {
  display: flex;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.8rem;

  strong {
    color: var(--vp-c-accent);
    font-family: var(--vp-font-mono);
    font-variant-numeric: tabular-nums;
  }
}

.dual-range {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
}

input[type="range"] {
  width: 100%;
  accent-color: var(--vp-c-accent);
  cursor: pointer;
}

.de-panel {
  margin-bottom: 0.8rem;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
}

.de-panel-label {
  margin-bottom: 0.4rem;
  color: var(--vp-c-text-mute);
  font-size: 0.76rem;
  font-weight: 600;
}

.de-svg {
  display: block;
  width: 100%;
  height: auto;
}

.svg-axis {
  stroke: var(--vp-c-text-mute);
  stroke-width: 1;
}

.svg-lbl {
  fill: var(--ink);
  font-family: var(--vp-font-mono);
  font-size: 10.5px;
  font-weight: 700;
}

.svg-clk1 {
  stroke: var(--vp-c-accent);
  stroke-width: 2;
}

.svg-clk2 {
  stroke: #c27803;
  stroke-width: 2;
}

.svg-clk1-guide {
  stroke: var(--vp-c-accent);
  stroke-width: 1;
  stroke-dasharray: 3 3;
  opacity: 0.6;
}

.svg-clk2-guide {
  stroke: #c27803;
  stroke-width: 1.2;
  stroke-dasharray: 3 3;
  opacity: 0.8;
}

.svg-hold-zone,
.svg-setup-zone {
  fill: #c27803;
  opacity: 0.14;

  &.is-fail {
    fill: #c83e37;
    opacity: 0.28;
  }
}

.svg-zone-lbl {
  fill: #c83e37;
  font-family: var(--vp-font-mono);
  font-size: 9px;
  font-weight: 700;
}

.svg-old {
  fill: var(--vp-c-bg-alt);
  stroke: var(--vp-c-border);
  stroke-width: 1.2;
}

.svg-trans {
  fill: rgb(194 120 3 / 26%);
  stroke: #c27803;
  stroke-width: 1.4;

  &.is-fail {
    fill: rgb(200 62 55 / 32%);
    stroke: #c83e37;
  }
}

.svg-new {
  fill: rgb(30 122 86 / 16%);
  stroke: #1e7a56;
  stroke-width: 1.3;
}

.svg-in {
  fill: var(--ink);
  font-size: 9.5px;
  font-weight: 600;
}

.svg-tick {
  fill: var(--vp-c-text-mute);
  font-family: var(--vp-font-mono);
  font-size: 9px;
}

.svg-tick-g {
  fill: #1e7a56;
  font-family: var(--vp-font-mono);
  font-size: 9px;
  font-weight: 600;
}

.svg-tick-b {
  fill: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 9px;
  font-weight: 600;
}

.svg-tick-r {
  fill: #c27803;
  font-family: var(--vp-font-mono);
  font-size: 9px;
  font-weight: 600;
}

.sta-warn {
  margin: 0.55rem 0 0 !important;
  padding: 0.5rem 0.65rem;
  border-left: 3px solid #c83e37;
  background: rgb(200 62 55 / 8%);
  color: var(--vp-c-text);
  font-size: 0.78rem;
  line-height: 1.5;
  text-align: left !important;
}

.pipe-t1 { fill: rgb(37 99 235 / 22%); stroke: #2563eb; stroke-width: 1.4; }
.pipe-t2 { fill: rgb(30 122 86 / 22%); stroke: #1e7a56; stroke-width: 1.4; }
.pipe-t3 { fill: rgb(194 120 3 / 22%); stroke: #c27803; stroke-width: 1.4; }
.pipe-t4 { fill: rgb(124 58 237 / 22%); stroke: #7c3aed; stroke-width: 1.4; }

.pipe-txt {
  fill: var(--ink);
  font-size: 10.5px;
  font-weight: 600;
}

.de-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}

.de-metric {
  padding: 0.45rem 0.6rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);

  span {
    display: block;
    color: var(--vp-c-text-mute);
    font-size: 0.71rem;
  }

  strong {
    display: block;
    margin-top: 0.14rem;
    color: var(--ink);
    font-family: var(--vp-font-mono);
    font-size: 0.84rem;
    font-variant-numeric: tabular-nums;

    &.c-ok { color: #1e7a56; }
    &.c-bad { color: #c83e37; }
  }
}

@media (max-width: 719px) {
  .de-controls {
    grid-template-columns: 1fr;
  }

  .de-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
