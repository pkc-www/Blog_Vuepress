<script setup lang="ts">
import { computed, ref } from "vue";

type QuantMode = "round" | "trunc";
const bits = ref(4);          // 3..6 bit
const vRef = ref(5.0);        // V
const vIn = ref(3.15);        // V
const quantMode = ref<QuantMode>("round");
const activeStep = ref(4);    // 1..bits

interface Preset {
  label: string;
  bits: number;
  vRef: number;
  vIn: number;
  qMode: QuantMode;
}

const presets: Preset[] = [
  { label: "4 位 SAR 逼近 (3.15V)", bits: 4, vRef: 5.0, vIn: 3.15, qMode: "round" },
  { label: "3 位粗糙量化对比", bits: 3, vRef: 5.0, vIn: 2.75, qMode: "round" },
  { label: "舍尾量化 vs 中值误差", bits: 3, vRef: 5.0, vIn: 2.75, qMode: "trunc" },
  { label: "6 位高分辨率逼近", bits: 6, vRef: 5.0, vIn: 3.62, qMode: "round" },
];

const applyPreset = (p: Preset): void => {
  bits.value = p.bits;
  vRef.value = p.vRef;
  vIn.value = p.vIn;
  quantMode.value = p.qMode;
  activeStep.value = p.bits;
};

const vInClamped = computed(() => Math.min(vRef.value, Math.max(0, vIn.value)));
const shownStep = computed(() => Math.min(bits.value, Math.max(1, activeStep.value)));

const sar = computed(() => {
  const n = bits.value;
  const levels = 1 << n;
  const lsb = vRef.value / levels;
  // In mid-tread rounding, shifting input by +0.5 LSB centers quantization error to [-0.5 LSB, +0.5 LSB]
  const vCompareTarget = quantMode.value === "round" ? vInClamped.value + 0.5 * lsb : vInClamped.value;

  let code = 0;
  const steps: {
    cycle: number;
    bitIdx: number;
    trialCode: number;
    trialV: number;
    kept: boolean;
    afterCode: number;
    afterV: number;
  }[] = [];

  for (let k = 0; k < n; k++) {
    const bitPos = n - 1 - k;
    const trialCode = code | (1 << bitPos);
    const trialV = trialCode * lsb;
    const kept = vCompareTarget >= trialV;
    if (kept) code = trialCode;
    steps.push({
      cycle: k + 1,
      bitIdx: bitPos,
      trialCode,
      trialV,
      kept,
      afterCode: code,
      afterV: code * lsb,
    });
  }

  const finalV = code * lsb;
  const errV = finalV - vInClamped.value;
  const errLsb = errV / lsb;
  const binStr = code.toString(2).padStart(n, "0");
  const sqnrDb = 6.02 * n + 1.76;

  return { n, levels, lsb, code, finalV, errV, errLsb, binStr, sqnrDb, steps };
});

// Left SVG: SAR binary search convergence over cycles 1..n
const SW = 330;
const SH = 228;
const sx = (c: number): number => 42 + ((c - 0.5) / sar.value.n) * (SW - 58);
const sy = (v: number): number => SH - 32 - (v / vRef.value) * (SH - 50);

// Right SVG: Staircase ADC transfer + quantization error sawtooth
const QW = 330;
const QH = 228;
const qx = (v: number): number => 40 + (v / vRef.value) * (QW - 54);
const qyCode = (d: number): number => 130 - (d / (sar.value.levels - 1)) * 106;
const qyErr = (eLsb: number): number => 176 - eLsb * 24; // eLsb in [-1, +1] -> [200..152]

const quantPaths = computed(() => {
  const { n, levels, lsb } = sar.value;
  const V = vRef.value;
  const isRound = quantMode.value === "round";
  const stair: string[] = [];
  const err: string[] = [];

  const samples = 240;
  for (let i = 0; i <= samples; i++) {
    const v = (V * i) / samples;
    let d = isRound ? Math.floor((v + 0.5 * lsb) / lsb) : Math.floor(v / lsb);
    if (d >= levels) d = levels - 1;
    if (d < 0) d = 0;
    const eLsb = (d * lsb - v) / lsb;
    stair.push(`${i === 0 ? "M" : "L"}${qx(v).toFixed(1)},${qyCode(d).toFixed(1)}`);
    err.push(`${i === 0 ? "M" : "L"}${qx(v).toFixed(1)},${qyErr(Math.max(-1.05, Math.min(1.05, eLsb))).toFixed(1)}`);
  }
  return { stair: stair.join(" "), err: err.join(" "), maxCode: (1 << n) - 1 };
});

const stepBackward = (): void => {
  activeStep.value = Math.max(1, shownStep.value - 1);
};
const stepForward = (): void => {
  activeStep.value = Math.min(bits.value, shownStep.value + 1);
};
</script>

<template>
  <div class="de-lab">
    <div class="de-head">
      <div>
        <span class="de-badge">交互实验 · INTERACTIVE LAB</span>
        <h4 class="de-title">逐次逼近型（SAR）ADC 二分试探与量化误差实验室</h4>
      </div>
      <span class="de-regime">
        {{ sar.binStr }}<sub>(2)</sub> = {{ sar.code }}<sub>(10)</sub>
      </span>
    </div>

    <div class="de-presets">
      <button
        v-for="p in presets"
        :key="p.label"
        type="button"
        class="de-chip"
        @click="applyPreset(p)"
      >
        {{ p.label }}
      </button>
      <button
        type="button"
        class="de-chip"
        :class="{ 'is-active': quantMode === 'round' }"
        @click="quantMode = 'round'"
      >
        中值四舍五入 (±½LSB)
      </button>
      <button
        type="button"
        class="de-chip"
        :class="{ 'is-active': quantMode === 'trunc' }"
        @click="quantMode = 'trunc'"
      >
        舍尾量化 (−1~0 LSB)
      </button>
    </div>

    <div class="de-controls">
      <label class="de-slider">
        <span class="de-slider-row">
          <span>模拟输入电压 v<sub>I</sub></span>
          <strong>{{ vInClamped.toFixed(2) }} V</strong>
        </span>
        <input v-model.number="vIn" type="range" min="0" :max="vRef" step="0.02" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>分辨率位数 n</span>
          <strong>{{ bits }} bit（{{ sar.levels }} 级）</strong>
        </span>
        <input v-model.number="bits" type="range" min="3" max="6" step="1" @input="activeStep = bits" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>基准电压 V<sub>REF</sub></span>
          <strong>{{ vRef.toFixed(1) }} V</strong>
        </span>
        <input v-model.number="vRef" type="range" min="3.3" max="8.0" step="0.1" />
      </label>
    </div>

    <div class="adc-grid">
      <!-- Left: SAR binary search convergence -->
      <div class="de-panel">
        <div class="sar-head-row">
          <span class="de-panel-label">SAR 逐位二分试探（第 1 → {{ shownStep }}/{{ bits }} 拍）</span>
          <div class="step-btns">
            <button type="button" class="step-btn" :disabled="shownStep <= 1" @click="stepBackward">上拍</button>
            <button type="button" class="step-btn" :disabled="shownStep >= bits" @click="stepForward">下拍</button>
            <button type="button" class="step-btn" @click="activeStep = bits">全部</button>
          </div>
        </div>
        <svg :viewBox="`0 0 ${SW} ${SH}`" class="de-svg">
          <line x1="42" :y1="SH - 32" :x2="SW - 12" :y2="SH - 32" class="svg-axis" />
          <line x1="42" y1="16" x2="42" :y2="SH - 32" class="svg-axis" />

          <!-- Target v_I line -->
          <line x1="42" :y1="sy(vInClamped)" :x2="SW - 14" :y2="sy(vInClamped)" class="svg-vin" />
          <text x="48" y="16" class="svg-vin-lbl" text-anchor="start">
            目标输入 v_I = {{ vInClamped.toFixed(2) }} V（红虚线）
          </text>

          <!-- Trial bars and dots -->
          <template v-for="st in sar.steps.slice(0, shownStep)" :key="st.cycle">
            <line
              :x1="sx(st.cycle)"
              :y1="SH - 32"
              :x2="sx(st.cycle)"
              :y2="sy(st.trialV)"
              class="svg-trial-stem"
              :class="st.kept ? 'is-keep' : 'is-drop'"
            />
            <circle
              :cx="sx(st.cycle)"
              :cy="sy(st.trialV)"
              r="5"
              :class="st.kept ? 'svg-dot-keep' : 'svg-dot-drop'"
            />
            <text :x="sx(st.cycle)" :y="SH - 16" class="svg-tick" text-anchor="middle">D{{ st.bitIdx }}</text>
            <text
              :x="sx(st.cycle)"
              :y="sy(st.trialV) - 9"
              :class="st.kept ? 'svg-bit-keep' : 'svg-bit-drop'"
              text-anchor="middle"
            >
              {{ st.kept ? "留1" : "退0" }}
            </text>
          </template>

          <text x="36" :y="sy(vRef) + 4" class="svg-tick" text-anchor="end">{{ vRef.toFixed(1) }}V</text>
          <text x="36" :y="SH - 28" class="svg-tick" text-anchor="end">0</text>
        </svg>
      </div>

      <!-- Right: Staircase transfer curve + quantization error sawtooth -->
      <div class="de-panel">
        <div class="de-panel-label">ADC 量化阶梯特性 D(v<sub>I</sub>)（上）与量化误差 e<sub>q</sub>（下，单位 LSB）</div>
        <svg :viewBox="`0 0 ${QW} ${QH}`" class="de-svg">
          <!-- Top: Staircase -->
          <line x1="40" y1="130" :x2="QW - 12" y2="130" class="svg-axis" />
          <line x1="40" y1="20" x2="40" y2="130" class="svg-axis" />
          <line :x1="qx(0)" :y1="qyCode(0)" :x2="qx(vRef)" :y2="qyCode(quantPaths.maxCode)" class="svg-ideal" />
          <path :d="quantPaths.stair" fill="none" class="svg-stair" />
          <circle :cx="qx(vInClamped)" :cy="qyCode(sar.code)" r="4.5" class="svg-op" />
          <text x="34" y="28" class="svg-tick" text-anchor="end">{{ quantPaths.maxCode }}</text>
          <text x="34" y="133" class="svg-tick" text-anchor="end">0</text>

          <!-- Bottom: Quantization error sawtooth -->
          <line x1="40" y1="176" :x2="QW - 12" y2="176" class="svg-axis" />
          <line x1="40" y1="148" x2="40" y2="206" class="svg-axis" />
          <line x1="40" :y1="qyErr(0.5)" :x2="QW - 12" :y2="qyErr(0.5)" class="svg-err-bound" />
          <line x1="40" :y1="qyErr(-0.5)" :x2="QW - 12" :y2="qyErr(-0.5)" class="svg-err-bound" />
          <path :d="quantPaths.err" fill="none" class="svg-err" />
          <circle :cx="qx(vInClamped)" :cy="qyErr(Math.max(-1, Math.min(1, sar.errLsb)))" r="3.8" class="svg-op-err" />
          <text x="34" :y="qyErr(0.5) + 3" class="svg-tick" text-anchor="end">+0.5</text>
          <text x="34" :y="qyErr(-0.5) + 3" class="svg-tick" text-anchor="end">-0.5</text>
          <text :x="QW - 12" y="219" class="svg-tick" text-anchor="end">v_I ({{ vRef.toFixed(1) }}V)</text>
        </svg>
      </div>
    </div>

    <div class="de-metrics">
      <div class="de-metric">
        <span>量化台阶 1 LSB (Δ)</span>
        <strong>{{ (sar.lsb * 1000).toFixed(1) }} mV</strong>
      </div>
      <div class="de-metric">
        <span>重建 DAC 电压 v<sub>DAC</sub></span>
        <strong>{{ sar.finalV.toFixed(3) }} V</strong>
      </div>
      <div class="de-metric">
        <span>当前量化误差 e<sub>q</sub></span>
        <strong>{{ (sar.errV * 1000).toFixed(1) }} mV ({{ sar.errLsb >= 0 ? "+" : "" }}{{ sar.errLsb.toFixed(2) }} LSB)</strong>
      </div>
      <div class="de-metric">
        <span>理想信噪比 SQNR</span>
        <strong>{{ sar.sqnrDb.toFixed(1) }} dB</strong>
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
  font-size: 0.78rem;
  font-weight: 700;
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
  font-size: 0.81rem;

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

.adc-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
  margin-bottom: 0.8rem;
}

.de-panel {
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
}

.sar-head-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.35rem;
}

.de-panel-label {
  margin-bottom: 0.35rem;
  color: var(--vp-c-text-mute);
  font-size: 0.75rem;
  font-weight: 600;
}

.sar-head-row .de-panel-label {
  margin-bottom: 0;
}

.step-btns {
  display: inline-flex;
  gap: 0.25rem;
}

.step-btn {
  padding: 0.14rem 0.44rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text);
  font-size: 0.72rem;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--vp-c-accent);
    color: var(--vp-c-accent);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.de-svg {
  display: block;
  width: 100%;
  height: auto;
}

.svg-axis { stroke: var(--vp-c-text-mute); stroke-width: 1; }
.svg-vin { stroke: #c83e37; stroke-width: 1.5; stroke-dasharray: 4 3; }
.svg-vin-lbl { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 600; }
.svg-trial-stem { stroke-width: 2; stroke-dasharray: 2 2; &.is-keep { stroke: #1e7a56; } &.is-drop { stroke: #c83e37; opacity: 0.65; } }
.svg-dot-keep { fill: #1e7a56; stroke: var(--vp-c-bg); stroke-width: 1.5; }
.svg-dot-drop { fill: var(--vp-c-bg); stroke: #c83e37; stroke-width: 2; }
.svg-bit-keep { fill: #1e7a56; font-size: 9px; font-weight: 700; }
.svg-bit-drop { fill: #c83e37; font-size: 9px; font-weight: 700; }
.svg-ideal { stroke: var(--vp-c-border); stroke-width: 1.2; stroke-dasharray: 4 3; }
.svg-stair { stroke: var(--vp-c-accent); stroke-width: 2.1; }
.svg-op { fill: var(--vp-c-accent); stroke: var(--vp-c-bg); stroke-width: 1.8; }
.svg-err-bound { stroke: var(--vp-c-border); stroke-width: 1; stroke-dasharray: 3 3; }
.svg-err { stroke: #c27803; stroke-width: 1.7; }
.svg-op-err { fill: #c83e37; stroke: var(--vp-c-bg); stroke-width: 1.4; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 9px; }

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
    font-size: 0.82rem;
    font-variant-numeric: tabular-nums;
  }
}

@media (max-width: 719px) {
  .de-controls,
  .adc-grid {
    grid-template-columns: 1fr;
  }

  .de-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
