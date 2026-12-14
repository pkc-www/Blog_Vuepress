<script setup lang="ts">
import { computed, ref } from "vue";

type GenMode = "square" | "triangle" | "duty";
const mode = ref<GenMode>("square");
const uz = ref(6.0);       // Zener clamp +-U_Z (V)
const r1K = ref(10);       // R1 (kOhm)
const r2K = ref(10);       // R2 (kOhm)
const rTimeK = ref(10);    // Timing resistor R (kOhm)
const cUf = ref(0.1);      // Timing cap C (uF)
const dutyPos = ref(0.5);  // Potentiometer ratio alpha in [0.15..0.85] for duty mode
const uRef = ref(0.0);     // Reference offset U_REF for hysteresis comparator curve (V)

interface Preset {
  label: string;
  mode: GenMode;
  r1: number;
  r2: number;
  duty: number;
  uRef: number;
}

const presets: Preset[] = [
  { label: "对称矩形波发生器 (R1=R2)", mode: "square", r1: 10, r2: 10, duty: 0.5, uRef: 0 },
  { label: "窄滞回高频率矩形波 (R1≪R2)", mode: "square", r1: 4, r2: 20, duty: 0.5, uRef: 0 },
  { label: "三角波—方波发生器（线性积分）", mode: "triangle", r1: 10, r2: 20, duty: 0.5, uRef: 0 },
  { label: "占空比可调（25% 窄脉冲）", mode: "duty", r1: 10, r2: 10, duty: 0.25, uRef: 0 },
  { label: "滞回窗口右移 (U_REF = +2V)", mode: "square", r1: 10, r2: 10, duty: 0.5, uRef: 2.0 },
];

const applyPreset = (p: Preset): void => {
  mode.value = p.mode;
  r1K.value = p.r1;
  r2K.value = p.r2;
  dutyPos.value = p.duty;
  uRef.value = p.uRef;
};

const calc = computed(() => {
  const UZ = uz.value;
  const R1 = r1K.value;
  const R2 = r2K.value;
  const R = rTimeK.value;
  const C = cUf.value; // kOhm * uF = ms!

  // Hysteresis comparator thresholds with optional U_REF offset:
  // u_P = (R2/(R1+R2))*U_REF + (R1/(R1+R2))*u_O
  const beta = R1 / (R1 + R2);
  const shift = (R2 / (R1 + R2)) * uRef.value;
  const utPos = shift + beta * UZ;
  const utNeg = shift - beta * UZ;
  const deltaUt = utPos - utNeg;

  if (mode.value === "triangle") {
    // Integrator + non-inverting hysteresis comparator:
    // Thresholds +- (R1/R2) * U_Z (require R1 < R2 so |U_T| < U_Z)
    const ratio = Math.min(0.9, R1 / Math.max(R2, 1));
    const triPeak = ratio * UZ;
    // Slope of integrator |du_o/dt| = U_Z / (R*C) -> half-period = 2*triPeak / (U_Z/(RC)) = 2*R*C*(R1/R2)
    const tHalf = 2 * R * C * ratio; // ms
    const period = 2 * tHalf;
    const freqHz = 1000 / Math.max(period, 1e-6);
    return {
      utPos: triPeak,
      utNeg: -triPeak,
      deltaUt: 2 * triPeak,
      t1: tHalf,
      t2: tHalf,
      period,
      freqHz,
      dutyPct: 50,
      triPeak,
    };
  }

  // RC exponential relaxation oscillator (square or duty-adjustable)
  // T = 2 R C ln(1 + 2*R1/R2) when symmetric
  const lnFactor = Math.log((1 + beta) / (1 - beta));
  const rCharge = mode.value === "duty" ? R * 2 * dutyPos.value : R;
  const rDis = mode.value === "duty" ? R * 2 * (1 - dutyPos.value) : R;
  const t1 = rCharge * C * lnFactor;
  const t2 = rDis * C * lnFactor;
  const period = t1 + t2;
  const freqHz = 1000 / Math.max(period, 1e-6);
  const dutyPct = (t1 / Math.max(period, 1e-6)) * 100;
  return {
    utPos,
    utNeg,
    deltaUt,
    t1,
    t2,
    period,
    freqHz,
    dutyPct,
    triPeak: beta * UZ,
  };
});

const fmtTime = (ms: number): string => (ms >= 1 ? `${ms.toFixed(2)} ms` : `${(ms * 1000).toFixed(0)} μs`);
const fmtFreq = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${hz.toFixed(1)} Hz`);

// Left SVG: Hysteresis transfer characteristic (u_O vs u_I)
const W1 = 240;
const H1 = 216;
const vLim = computed(() => uz.value * 1.25);
const sxH = (v: number): number => 120 + (Math.max(-vLim.value, Math.min(vLim.value, v)) / vLim.value) * 96;
const syH = (v: number): number => 108 - (Math.max(-vLim.value, Math.min(vLim.value, v)) / vLim.value) * 82;

// Right SVG: Oscilloscope waveforms (u_C / u_tri top + u_O bottom)
const W2 = 380;
const H2 = 216;
const waves = computed(() => {
  const c = calc.value;
  const UZ = uz.value;
  const T = c.period;
  const TWin = T * 2.15;
  const N = 220;
  const sx2 = (t: number) => 38 + (t / TWin) * (W2 - 50);
  const syTop = (v: number) => 66 - (v / (UZ * 1.15)) * 46;
  const syBot = (v: number) => 164 - (v / (UZ * 1.15)) * 34;

  const topPts: string[] = [];
  const botPts: string[] = [];
  const ut = c.triPeak;

  for (let i = 0; i <= N; i++) {
    const t = (i / N) * TWin;
    const x = sx2(t);
    const tc = t % T;
    const hi = tc < c.t1;
    let vTop = 0;
    if (mode.value === "triangle") {
      vTop = hi ? -ut + (2 * ut * tc) / c.t1 : ut - (2 * ut * (tc - c.t1)) / c.t2;
    } else {
      // RC charging from -ut toward +UZ during t1, discharging from +ut toward -UZ during t2
      const tau1 = c.t1 / Math.max(Math.log((UZ + ut) / Math.max(UZ - ut, 1e-4)), 1e-4);
      const tau2 = c.t2 / Math.max(Math.log((UZ + ut) / Math.max(UZ - ut, 1e-4)), 1e-4);
      vTop = hi
        ? UZ - (UZ + ut) * Math.exp(-tc / tau1)
        : -UZ + (UZ + ut) * Math.exp(-(tc - c.t1) / tau2);
    }
    const vBot = hi ? UZ : -UZ;
    topPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syTop(vTop).toFixed(1)}`);
    botPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syBot(vBot).toFixed(1)}`);
  }

  return {
    top: topPts.join(" "),
    bot: botPts.join(" "),
    yUtHi: syTop(ut),
    yUtLo: syTop(-ut),
  };
});
</script>

<template>
  <div class="ae-lab">
    <div class="ae-head">
      <div>
        <span class="ae-badge">INTERACTIVE LAB · 第7章</span>
        <h4 class="ae-title">滞回比较器与非正弦波（矩形波/三角波）发生器实验室</h4>
      </div>
      <span class="ae-regime">f = {{ fmtFreq(calc.freqHz) }} · D = {{ calc.dutyPct.toFixed(0) }}%</span>
    </div>

    <div class="ae-presets">
      <button v-for="p in presets" :key="p.label" type="button" class="ae-chip" @click="applyPreset(p)">
        {{ p.label }}
      </button>
    </div>

    <div class="ae-controls">
      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>反馈电阻 R<sub>1</sub></span>
          <strong>{{ r1K }} kΩ</strong>
        </span>
        <input v-model.number="r1K" type="range" min="2" max="30" step="1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>反馈电阻 R<sub>2</sub></span>
          <strong>{{ r2K }} kΩ</strong>
        </span>
        <input v-model.number="r2K" type="range" min="4" max="40" step="1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>定时电阻 R</span>
          <strong>{{ rTimeK }} kΩ</strong>
        </span>
        <input v-model.number="rTimeK" type="range" min="2" max="50" step="1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>定时电容 C</span>
          <strong>{{ cUf.toFixed(2) }} μF</strong>
        </span>
        <input v-model.number="cUf" type="range" min="0.02" max="0.5" step="0.01" />
      </label>

      <label v-if="mode === 'duty'" class="ae-slider">
        <span class="ae-slider-row">
          <span>占空比电位器抽头 α</span>
          <strong>{{ (dutyPos * 100).toFixed(0) }}%</strong>
        </span>
        <input v-model.number="dutyPos" type="range" min="0.15" max="0.85" step="0.01" />
      </label>

      <label v-else class="ae-slider">
        <span class="ae-slider-row">
          <span>比较器偏置 U<sub>REF</sub>（平移窗口）</span>
          <strong>{{ uRef.toFixed(1) }} V</strong>
        </span>
        <input v-model.number="uRef" type="range" min="-3" max="3" step="0.2" />
      </label>
    </div>

    <div class="ae-grid">
      <div class="ae-panel">
        <div class="ae-panel-label">滞回电压传输特性（反相窗口）</div>
        <svg :viewBox="`0 0 ${W1} ${H1}`" class="ae-svg" role="img" aria-label="滞回比较器传输特性">
          <line x1="18" y1="108" x2="224" y2="108" class="svg-axis" />
          <line x1="120" y1="16" x2="120" y2="198" class="svg-axis" />
          <!-- Hysteresis loop -->
          <path
            :d="`M 22,${syH(uz)} H ${sxH(calc.utPos)} V ${syH(-uz)} H 218 M 218,${syH(-uz)} H ${sxH(calc.utNeg)} V ${syH(uz)} H 22`"
            fill="none"
            class="svg-loop"
          />
          <rect
            :x="sxH(calc.utNeg)"
            :y="syH(uz)"
            :width="Math.max(2, sxH(calc.utPos) - sxH(calc.utNeg))"
            :height="syH(-uz) - syH(uz)"
            class="svg-window"
          />
          <text :x="sxH(calc.utPos)" y="122" text-anchor="middle" class="svg-lbl-hi">
            +{{ calc.utPos.toFixed(1) }}V
          </text>
          <text :x="sxH(calc.utNeg)" y="122" text-anchor="middle" class="svg-lbl-lo">
            {{ calc.utNeg.toFixed(1) }}V
          </text>
          <text x="125" :y="syH(uz) - 4" class="svg-tick">+U_Z</text>
          <text x="125" :y="syH(-uz) + 11" class="svg-tick">-U_Z</text>
          <text x="224" y="103" text-anchor="end" class="svg-tick">u_I</text>
          <text x="115" y="22" text-anchor="end" class="svg-tick">u_O</text>
        </svg>
      </div>

      <div class="ae-panel">
        <div class="ae-panel-label">
          {{ mode === "triangle" ? "三角波 u_o2(t)（上）与同步方波 u_o1(t)（下）" : "电容指数充放电 u_C(t)（上）与矩形波 u_O(t)（下）" }}
        </div>
        <svg :viewBox="`0 0 ${W2} ${H2}`" class="ae-svg" role="img" aria-label="振荡器双踪示波器波形">
          <line x1="38" y1="66" :x2="W2 - 10" y2="66" class="svg-axis" />
          <line x1="38" y1="16" x2="38" y2="116" class="svg-axis" />
          <line x1="38" :y1="waves.yUtHi" :x2="W2 - 10" :y2="waves.yUtHi" class="svg-rail-hi" />
          <line x1="38" :y1="waves.yUtLo" :x2="W2 - 10" :y2="waves.yUtLo" class="svg-rail-lo" />
          <path :d="waves.top" fill="none" class="svg-vc" />

          <line x1="38" y1="164" :x2="W2 - 10" y2="164" class="svg-axis" />
          <line x1="38" y1="124" x2="38" y2="204" class="svg-axis" />
          <path :d="waves.bot" fill="none" class="svg-vo" />

          <text x="34" y="26" text-anchor="end" class="svg-lbl-vc">{{ mode === "triangle" ? "u_o2" : "u_C" }}</text>
          <text x="34" y="136" text-anchor="end" class="svg-lbl-vo">u_O</text>
          <text :x="W2 - 12" :y="waves.yUtHi - 3" text-anchor="end" class="svg-lbl-hi">+U_T</text>
          <text :x="W2 - 12" :y="waves.yUtLo + 10" text-anchor="end" class="svg-lbl-lo">-U_T</text>
          <text :x="W2 - 12" y="210" text-anchor="end" class="svg-tick">T = {{ fmtTime(calc.period) }}</text>
        </svg>
      </div>
    </div>

    <div class="ae-metrics">
      <div class="ae-metric">
        <span>正 / 负阈值 U<sub>T+</sub> / U<sub>T−</sub></span>
        <strong>{{ calc.utPos.toFixed(2) }} / {{ calc.utNeg.toFixed(2) }} V</strong>
      </div>
      <div class="ae-metric">
        <span>窗口回差宽度 ΔU<sub>T</sub></span>
        <strong>{{ calc.deltaUt.toFixed(2) }} V</strong>
      </div>
      <div class="ae-metric">
        <span>高 / 低电平时间 T<sub>1</sub> / T<sub>2</sub></span>
        <strong>{{ fmtTime(calc.t1) }} / {{ fmtTime(calc.t2) }}</strong>
      </div>
      <div class="ae-metric">
        <span>振荡频率 f / 周期 T</span>
        <strong>{{ fmtFreq(calc.freqHz) }} ({{ fmtTime(calc.period) }})</strong>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.ae-lab {
  margin: 1.5rem 0;
  padding: 1.15rem 1.25rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);
  font-size: 0.92rem;
  line-height: 1.5;
}

.ae-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.8rem;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid var(--vp-c-divider);
}

.ae-badge {
  display: inline-block;
  color: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.ae-title {
  margin: 0.15rem 0 0 !important;
  color: var(--ink);
  font-size: 1.04rem;
  font-weight: 700;
}

.ae-regime {
  padding: 0.2rem 0.6rem;
  border: 1px solid var(--vp-c-accent);
  border-radius: var(--r, 2px);
  background: var(--vp-c-accent-soft);
  color: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 0.76rem;
  font-weight: 600;
}

.ae-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.38rem;
  margin-bottom: 0.8rem;
}

.ae-chip {
  padding: 0.24rem 0.58rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
  color: var(--vp-c-text);
  font-size: 0.79rem;
  cursor: pointer;

  &:hover {
    border-color: var(--vp-c-accent);
    background: var(--vp-c-accent-soft);
    color: var(--vp-c-accent);
  }
}

.ae-controls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem 1rem;
  margin-bottom: 0.85rem;
}

.ae-slider {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.ae-slider-row {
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

input[type="range"] {
  width: 100%;
  accent-color: var(--vp-c-accent);
  cursor: pointer;
}

.ae-grid {
  display: grid;
  grid-template-columns: 1fr 1.55fr;
  gap: 0.75rem;
  margin-bottom: 0.8rem;
}

.ae-panel {
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
}

.ae-panel-label {
  margin-bottom: 0.35rem;
  color: var(--vp-c-text-mute);
  font-size: 0.75rem;
  font-weight: 600;
}

.ae-svg {
  display: block;
  width: 100%;
  height: auto;
}

.svg-axis { stroke: var(--vp-c-text-mute); stroke-width: 1; }
.svg-loop { stroke: var(--vp-c-accent); stroke-width: 2.2; stroke-linejoin: round; }
.svg-window { fill: var(--vp-c-accent); opacity: 0.1; }
.svg-rail-hi { stroke: #c83e37; stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-rail-lo { stroke: #c27803; stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-vc { stroke: var(--vp-c-accent); stroke-width: 2.2; stroke-linejoin: round; }
.svg-vo { stroke: #1e7a56; stroke-width: 2.1; stroke-linejoin: round; }
.svg-lbl-vc { fill: var(--vp-c-accent); font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 700; }
.svg-lbl-vo { fill: #1e7a56; font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 700; }
.svg-lbl-hi { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 8.5px; font-weight: 600; }
.svg-lbl-lo { fill: #c27803; font-family: var(--vp-font-mono); font-size: 8.5px; font-weight: 600; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 8.8px; }

.ae-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}

.ae-metric {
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
  .ae-controls,
  .ae-grid {
    grid-template-columns: 1fr;
  }

  .ae-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
