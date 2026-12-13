<script setup lang="ts">
import { computed, ref } from "vue";

type Mode555 = "astable" | "astable-diode" | "monostable";
const mode = ref<Mode555>("astable");
const r1K = ref(10);   // kOhm
const r2K = ref(10);   // kOhm
const capUf = ref(0.1); // uF
const vcc = ref(9);    // V

interface Preset {
  label: string;
  mode: Mode555;
  r1: number;
  r2: number;
  c: number;
  vcc: number;
}

const presets: Preset[] = [
  { label: "标准多谐 (D≈66.7%)", mode: "astable", r1: 10, r2: 10, c: 0.1, vcc: 9 },
  { label: "近似方波 (R1≪R2, D≈51%)", mode: "astable", r1: 2, r2: 47, c: 0.1, vcc: 9 },
  { label: "加二极管精准 50% 方波", mode: "astable-diode", r1: 10, r2: 10, c: 0.1, vcc: 9 },
  { label: "加二极管窄脉冲 (D=25%)", mode: "astable-diode", r1: 5, r2: 15, c: 0.1, vcc: 9 },
  { label: "单稳态定时 (tw≈1.1ms)", mode: "monostable", r1: 10, r2: 10, c: 0.1, vcc: 9 },
];

const applyPreset = (p: Preset): void => {
  mode.value = p.mode;
  r1K.value = p.r1;
  r2K.value = p.r2;
  capUf.value = p.c;
  vcc.value = p.vcc;
};

const LN2 = Math.LN2;
const LN3 = Math.log(3);

// All times in milliseconds (kOhm * uF = ms!)
const calc = computed(() => {
  const R1 = r1K.value;
  const R2 = r2K.value;
  const C = capUf.value;
  const V = vcc.value;
  const vLo = V / 3;
  const vHi = (2 * V) / 3;

  if (mode.value === "monostable") {
    const tw = R1 * C * LN3; // ms
    return {
      t1: tw,
      t2: 0,
      period: tw * 1.9,
      freqHz: 0,
      duty: 0,
      vLo,
      vHi,
      tauCharge: R1 * C,
      tauDis: R1 * C * 0.03,
    };
  }

  const rCharge = mode.value === "astable" ? R1 + R2 : R1;
  const t1 = rCharge * C * LN2;
  const t2 = R2 * C * LN2;
  const period = t1 + t2;
  const freqHz = period > 0 ? 1000 / period : 0;
  const duty = period > 0 ? (t1 / period) * 100 : 50;
  return {
    t1,
    t2,
    period,
    freqHz,
    duty,
    vLo,
    vHi,
    tauCharge: rCharge * C,
    tauDis: R2 * C,
  };
});

// Oscilloscope SVG geometry (2 periods for astable, 1 trigger+pulse cycle for monostable)
const W = 620;
const H = 248;
const tWindow = computed(() => (mode.value === "monostable" ? calc.value.t1 * 2.1 : calc.value.period * 2.2));
const sx = (t: number): number => 58 + (t / tWindow.value) * (W - 74);
const syC = (v: number): number => 126 - (v / vcc.value) * 96; // v_C(t) in [30..126]
const syO = (hi: boolean): number => (hi ? 160 : 212);          // v_O(t) in [160..212]

const wavePaths = computed(() => {
  const c = calc.value;
  const V = vcc.value;
  const TWin = tWindow.value;
  const N = 320;
  const vcPts: string[] = [];
  const voPts: string[] = [];
  const trigPts: string[] = [];

  if (mode.value === "monostable") {
    const tTrig = TWin * 0.14;
    const trigDur = TWin * 0.05;
    const tEnd = tTrig + c.t1;
    for (let i = 0; i <= N; i++) {
      const t = (TWin * i) / N;
      let vc = 0;
      let voHi = false;
      if (t >= tTrig && t < tEnd) {
        vc = V * (1 - Math.exp(-(t - tTrig) / c.tauCharge));
        voHi = true;
      } else if (t >= tEnd) {
        vc = c.vHi * Math.exp(-(t - tEnd) / Math.max(1e-4, c.tauDis));
        voHi = false;
      }
      vcPts.push(`${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${syC(vc).toFixed(1)}`);
      voPts.push(`${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${syO(voHi).toFixed(1)}`);
      const trigLow = t >= tTrig && t <= tTrig + trigDur;
      trigPts.push(`${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${(trigLow ? 116 : 42).toFixed(1)}`);
    }
    return { vc: vcPts.join(" "), vo: voPts.join(" "), trig: trigPts.join(" "), tTrig, tEnd };
  }

  // Astable steady-state starting at v_C = 1/3 Vcc (charging)
  for (let i = 0; i <= N; i++) {
    const t = (TWin * i) / N;
    const phase = t % c.period;
    let vc = c.vLo;
    let voHi = true;
    if (phase < c.t1) {
      vc = V - (V - c.vLo) * Math.exp(-phase / c.tauCharge);
      voHi = true;
    } else {
      vc = c.vHi * Math.exp(-(phase - c.t1) / c.tauDis);
      voHi = false;
    }
    vcPts.push(`${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${syC(vc).toFixed(1)}`);
    voPts.push(`${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${syO(voHi).toFixed(1)}`);
  }
  return { vc: vcPts.join(" "), vo: voPts.join(" "), trig: "", tTrig: 0, tEnd: 0 };
});

const fmtTime = (ms: number): string => {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 1) return `${ms.toFixed(2)} ms`;
  return `${(ms * 1000).toFixed(1)} μs`;
};

const fmtFreq = (hz: number): string => {
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)} kHz`;
  return `${hz.toFixed(1)} Hz`;
};

const modeTag = computed(() => {
  if (mode.value === "monostable") return "单稳态 · tw = R₁C·ln3";
  if (mode.value === "astable-diode") return `调占空比 · D = ${calc.value.duty.toFixed(1)}%`;
  return `标准多谐 · D = ${calc.value.duty.toFixed(1)}% (>50%)`;
});
</script>

<template>
  <div class="de-lab">
    <div class="de-head">
      <div>
        <span class="de-badge">交互实验 · INTERACTIVE LAB</span>
        <h4 class="de-title">555 定时器多谐振荡器与单稳态 RC 充放电波形实验室</h4>
      </div>
      <span class="de-regime">{{ modeTag }}</span>
    </div>

    <div class="de-presets">
      <button type="button" class="de-chip" :class="{ 'is-active': mode === 'astable' }" @click="mode = 'astable'">
        标准多谐振荡器
      </button>
      <button
        type="button"
        class="de-chip"
        :class="{ 'is-active': mode === 'astable-diode' }"
        @click="mode = 'astable-diode'"
      >
        加二极管调占空比
      </button>
      <button
        type="button"
        class="de-chip"
        :class="{ 'is-active': mode === 'monostable' }"
        @click="mode = 'monostable'"
      >
        单稳态触发器
      </button>
      <button
        v-for="p in presets"
        :key="p.label"
        type="button"
        class="de-chip"
        @click="applyPreset(p)"
      >
        {{ p.label }}
      </button>
    </div>

    <div class="de-controls">
      <label class="de-slider">
        <span class="de-slider-row">
          <span>电阻 R<sub>1</sub>{{ mode === "monostable" ? "（定时电阻 R）" : "" }}</span>
          <strong>{{ r1K }} kΩ</strong>
        </span>
        <input v-model.number="r1K" type="range" min="1" max="100" step="1" />
      </label>

      <label v-if="mode !== 'monostable'" class="de-slider">
        <span class="de-slider-row">
          <span>电阻 R<sub>2</sub>（放电支路）</span>
          <strong>{{ r2K }} kΩ</strong>
        </span>
        <input v-model.number="r2K" type="range" min="1" max="100" step="1" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>定时电容 C</span>
          <strong>{{ capUf.toFixed(2) }} μF</strong>
        </span>
        <input v-model.number="capUf" type="range" min="0.01" max="1.0" step="0.01" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>电源电压 V<sub>CC</sub>（观察频率是否改变！）</span>
          <strong>{{ vcc }} V</strong>
        </span>
        <input v-model.number="vcc" type="range" min="5" max="15" step="1" />
      </label>
    </div>

    <div class="de-panel">
      <div class="de-panel-label">
        同步双通道示波器：电容电压 v<sub>C</sub>(t)（上，实线）与输出端 v<sub>O</sub>(t)（下，绿色）
        <span v-if="mode === 'monostable'"> · 虚线为负触发脉冲 v<sub>I</sub>(t)</span>
      </div>
      <svg :viewBox="`0 0 ${W} ${H}`" class="de-svg">
        <!-- Threshold rails: 2/3 Vcc & 1/3 Vcc -->
        <line x1="58" :y1="syC(calc.vHi)" :x2="W - 14" :y2="syC(calc.vHi)" class="svg-rail-hi" />
        <line x1="58" :y1="syC(calc.vLo)" :x2="W - 14" :y2="syC(calc.vLo)" class="svg-rail-lo" />
        <text x="53" :y="syC(calc.vHi) + 3" class="svg-rail-txt-hi" text-anchor="end">2/3 Vcc</text>
        <text x="53" :y="syC(calc.vLo) + 3" class="svg-rail-txt-lo" text-anchor="end">1/3 Vcc</text>
        <text x="53" y="34" class="svg-tick" text-anchor="end">{{ vcc }}V</text>
        <text x="53" y="129" class="svg-tick" text-anchor="end">0</text>

        <!-- Axes -->
        <line x1="58" y1="126" :x2="W - 14" y2="126" class="svg-axis" />
        <line x1="58" y1="24" x2="58" y2="128" class="svg-axis" />
        <line x1="58" y1="212" :x2="W - 14" y2="212" class="svg-axis" />
        <line x1="58" y1="152" x2="58" y2="216" class="svg-axis" />

        <text x="53" y="164" class="svg-tick" text-anchor="end">V_OH</text>
        <text x="53" y="215" class="svg-tick" text-anchor="end">0</text>
        <text x="66" y="22" class="svg-lbl-vc">v_C(t)</text>
        <text x="66" y="152" class="svg-lbl-vo">v_O(t)</text>

        <!-- Optional trigger pulse in monostable -->
        <path v-if="mode === 'monostable'" :d="wavePaths.trig" fill="none" class="svg-trig" />

        <!-- Waveforms -->
        <path :d="wavePaths.vc" fill="none" class="svg-vc" />
        <path :d="wavePaths.vo" fill="none" class="svg-vo" />

        <!-- Interval markers -->
        <template v-if="mode !== 'monostable'">
          <line :x1="sx(calc.t1)" y1="30" :x2="sx(calc.t1)" y2="216" class="svg-guide" />
          <line :x1="sx(calc.period)" y1="30" :x2="sx(calc.period)" y2="216" class="svg-guide" />
          <text :x="sx(calc.t1 / 2)" y="232" class="svg-tick-b" text-anchor="middle">
            T1={{ fmtTime(calc.t1) }} (充)
          </text>
          <text :x="sx(calc.t1 + calc.t2 / 2)" y="232" class="svg-tick-g" text-anchor="middle">
            T2={{ fmtTime(calc.t2) }} (放)
          </text>
        </template>
        <template v-else>
          <line :x1="sx(wavePaths.tTrig)" y1="30" :x2="sx(wavePaths.tTrig)" y2="216" class="svg-guide" />
          <line :x1="sx(wavePaths.tEnd)" y1="30" :x2="sx(wavePaths.tEnd)" y2="216" class="svg-guide" />
          <text :x="sx((wavePaths.tTrig + wavePaths.tEnd) / 2)" y="232" class="svg-tick-b" text-anchor="middle">
            暂稳态脉宽 t_w = R1*C*ln3 = {{ fmtTime(calc.t1) }}
          </text>
        </template>
        <text :x="W - 14" y="242" class="svg-tick" text-anchor="end">t (窗口 {{ fmtTime(tWindow) }})</text>
      </svg>

      <p class="timer-note">
        <strong>为什么拖动 V<sub>CC</sub> 不会改变振荡频率或脉宽？</strong>因为内部三只 5 kΩ 分压电阻使上下比较阈值始终锁定在
        <code>(2/3) V<sub>CC</sub></code> 与 <code>(1/3) V<sub>CC</sub></code>，充放电指数式中的 <code>V<sub>CC</sub></code>
        精确消去——这正是 555 定时器抗电源电压波动的精髓！
      </p>
    </div>

    <div class="de-metrics">
      <div class="de-metric">
        <span>{{ mode === "monostable" ? "暂稳态脉宽 tw" : "高电平充电时间 T₁" }}</span>
        <strong>{{ fmtTime(calc.t1) }}</strong>
      </div>
      <div class="de-metric">
        <span>{{ mode === "monostable" ? "放电管 T_D 状态" : "低电平放电时间 T₂" }}</span>
        <strong>{{ mode === "monostable" ? "稳态导通 / 暂稳截止" : fmtTime(calc.t2) }}</strong>
      </div>
      <div class="de-metric">
        <span>{{ mode === "monostable" ? "定时公式" : "振荡频率 f / 周期 T" }}</span>
        <strong>
          {{ mode === "monostable" ? "1.10 · R₁C" : `${fmtFreq(calc.freqHz)} (${fmtTime(calc.period)})` }}
        </strong>
      </div>
      <div class="de-metric">
        <span>比较阈值 (1/3 &amp; 2/3 V<sub>CC</sub>)</span>
        <strong>{{ calc.vLo.toFixed(1) }} / {{ calc.vHi.toFixed(1) }} V</strong>
      </div>
    </div>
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

.de-regime {
  padding: 0.2rem 0.6rem;
  border: 1px solid var(--vp-c-accent);
  border-radius: var(--r, 2px);
  background: var(--vp-c-accent-soft);
  color: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 0.76rem;
  font-weight: 600;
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem 1.1rem;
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
  font-size: 0.82rem;

  strong {
    color: var(--vp-c-accent);
    font-family: var(--vp-font-mono);
    font-variant-numeric: tabular-nums;
  }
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

.svg-axis { stroke: var(--vp-c-text-mute); stroke-width: 1; }
.svg-rail-hi { stroke: #c83e37; stroke-width: 1.1; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-rail-lo { stroke: #c27803; stroke-width: 1.1; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-rail-txt-hi { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 9px; font-weight: 600; }
.svg-rail-txt-lo { fill: #c27803; font-family: var(--vp-font-mono); font-size: 9px; font-weight: 600; }
.svg-guide { stroke: var(--vp-c-border); stroke-width: 1; stroke-dasharray: 3 3; }
.svg-vc { stroke: var(--vp-c-accent); stroke-width: 2.3; stroke-linejoin: round; }
.svg-vo { stroke: #1e7a56; stroke-width: 2.2; stroke-linejoin: round; }
.svg-trig { stroke: #c83e37; stroke-width: 1.4; stroke-dasharray: 4 3; opacity: 0.8; }
.svg-lbl-vc { fill: var(--vp-c-accent); font-family: var(--vp-font-mono); font-size: 10px; font-weight: 700; }
.svg-lbl-vo { fill: #1e7a56; font-family: var(--vp-font-mono); font-size: 10px; font-weight: 700; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 9.2px; }
.svg-tick-b { fill: var(--vp-c-accent); font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 600; }
.svg-tick-g { fill: #1e7a56; font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 600; }

.timer-note {
  margin: 0.5rem 0 0 !important;
  color: var(--vp-c-text-mute);
  font-size: 0.77rem;
  line-height: 1.5;
  text-align: left !important;

  strong { color: var(--ink); }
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
    font-size: 0.83rem;
    font-variant-numeric: tabular-nums;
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
