<script setup lang="ts">
import { computed, ref } from "vue";

const vcc = ref(12);      // V
const rbK = ref(300);     // kOhm
const rcK = ref(3.0);     // kOhm
const rlK = ref(6.0);     // kOhm
const beta = ref(80);
const uimMv = ref(20);    // mV peak input

const UBE = 0.7;
const UCES = 0.3;

interface Preset {
  label: string;
  vcc: number;
  rbK: number;
  rcK: number;
  rlK: number;
  beta: number;
  uimMv: number;
}

const presets: Preset[] = [
  { label: "最佳 Q 点（对称不失真）", vcc: 12, rbK: 300, rcK: 3.0, rlK: 6.0, beta: 60, uimMv: 20 },
  { label: "截止失真（Rb 过大，顶部削波）", vcc: 12, rbK: 720, rcK: 3.0, rlK: 6.0, beta: 60, uimMv: 32 },
  { label: "饱和失真（Rb 过小，底部削波）", vcc: 12, rbK: 170, rcK: 3.0, rlK: 6.0, beta: 75, uimMv: 28 },
  { label: "重负载变陡（交流负载线限幅）", vcc: 12, rbK: 300, rcK: 3.0, rlK: 1.5, beta: 60, uimMv: 35 },
];

const applyPreset = (p: Preset): void => {
  vcc.value = p.vcc;
  rbK.value = p.rbK;
  rcK.value = p.rcK;
  rlK.value = p.rlK;
  beta.value = p.beta;
  uimMv.value = p.uimMv;
};

const calc = computed(() => {
  const V = vcc.value;
  const Rb = rbK.value; // kOhm
  const Rc = rcK.value; // kOhm
  const RL = rlK.value; // kOhm
  const B = beta.value;
  const ibqUa = ((V - UBE) / Rb) * 1000; // uA
  const icSatMa = (V - UCES) / Rc;       // mA
  const icIdealMa = (B * ibqUa) / 1000;  // mA
  const qSaturated = icIdealMa >= icSatMa;
  const icqMa = Math.min(icIdealMa, icSatMa);
  const uceqV = Math.max(UCES, V - icqMa * Rc);
  const rbeK = (0.2 + ((1 + B) * 0.026) / Math.max(icqMa, 0.05)); // kOhm
  const rlPrimeK = (Rc * RL) / (Rc + RL); // kOhm
  const au = qSaturated ? 0 : -(B * rlPrimeK) / rbeK;

  // Maximum undistorted output amplitude (peak, V) along AC load line
  const maxPosV = icqMa * rlPrimeK;           // before cutoff (iC -> 0, uCE rises)
  const maxNegV = Math.max(0, uceqV - UCES);  // before saturation (uCE -> UCES)
  const uomPeakV = Math.min(maxPosV, maxNegV);
  const uomRmsV = uomPeakV / Math.SQRT2;

  // AC signal peak swing (ideal)
  const uoIdealPeak = Math.abs(au) * (uimMv.value / 1000);
  const clipTop = !qSaturated && uoIdealPeak > maxPosV + 0.02; // cutoff distortion -> top of uo clipped
  const clipBot = qSaturated || uoIdealPeak > maxNegV + 0.02;  // saturation distortion -> bottom of uo clipped

  let status = "正常线性放大";
  let statusKind: "ok" | "warn" | "err" = "ok";
  if (qSaturated) {
    status = "静态已深度饱和";
    statusKind = "err";
  } else if (clipTop && clipBot) {
    status = "双向削波失真（幅值过大）";
    statusKind = "err";
  } else if (clipTop) {
    status = "截止失真（u_o 顶部削波）";
    statusKind = "warn";
  } else if (clipBot) {
    status = "饱和失真（u_o 底部削波）";
    statusKind = "warn";
  }

  return {
    ibqUa,
    icqMa,
    icSatMa,
    uceqV,
    rbeK,
    rlPrimeK,
    au,
    maxPosV,
    maxNegV,
    uomPeakV,
    uomRmsV,
    uoIdealPeak,
    clipTop,
    clipBot,
    qSaturated,
    status,
    statusKind,
  };
});

// Left SVG: Output characteristics + DC/AC load lines
const W1 = 330;
const H1 = 230;
const maxUce = computed(() => Math.max(14, Math.ceil(vcc.value * 1.15)));
const maxIc = computed(() => Math.max(5, Math.ceil((vcc.value / rcK.value) * 1.35)));
const sx1 = (u: number): number => 44 + (Math.max(0, Math.min(u, maxUce.value)) / maxUce.value) * (W1 - 58);
const sy1 = (ic: number): number => 196 - (Math.max(0, Math.min(ic, maxIc.value)) / maxIc.value) * 172;

// Characteristic curves for 5 representative iB values
const ibCurves = computed(() => {
  const B = beta.value;
  const maxI = maxIc.value;
  const steps = 5;
  const curves: { ibUa: number; d: string; endX: number; endY: number }[] = [];
  for (let k = 1; k <= steps; k++) {
    const icTarget = (maxI * 0.88 * k) / steps;
    const ibUa = (icTarget * 1000) / B;
    const pts: string[] = [];
    for (let j = 0; j <= 40; j++) {
      const u = (j / 40) * maxUce.value;
      const knee = 1 - Math.exp(-u / 0.25);
      const early = 1 + u / 120;
      const ic = Math.min(maxI, icTarget * knee * early);
      pts.push(`${j === 0 ? "M" : "L"}${sx1(u).toFixed(1)},${sy1(ic).toFixed(1)}`);
    }
    curves.push({
      ibUa,
      d: pts.join(" "),
      endX: sx1(maxUce.value),
      endY: sy1(Math.min(maxI, icTarget * (1 + maxUce.value / 120))),
    });
  }
  return curves;
});

// AC load line endpoints: passes through Q(uceq, icq) with slope -1/RL'
const acLine = computed(() => {
  const c = calc.value;
  const uInt = c.uceqV + c.icqMa * c.rlPrimeK;
  const icInt = c.icqMa + c.uceqV / c.rlPrimeK;
  // Clip to plot box [0..maxUce] x [0..maxIc]
  const u1 = Math.max(0, c.uceqV - (Math.min(icInt, maxIc.value) - c.icqMa) * c.rlPrimeK);
  const ic1 = Math.min(icInt, maxIc.value);
  const u2 = Math.min(uInt, maxUce.value);
  const ic2 = Math.max(0, c.icqMa - (u2 - c.uceqV) / c.rlPrimeK);
  // Active dynamic swing segment along AC load line
  const uSwingLo = Math.max(UCES, c.uceqV - c.uoIdealPeak);
  const uSwingHi = Math.min(uInt, c.uceqV + c.uoIdealPeak);
  const icSwingHi = Math.max(0, c.icqMa + (c.uceqV - uSwingLo) / c.rlPrimeK);
  const icSwingLo = Math.max(0, c.icqMa - (uSwingHi - c.uceqV) / c.rlPrimeK);
  return { u1, ic1, u2, ic2, uSwingLo, uSwingHi, icSwingHi, icSwingLo, uInt };
});

// Right SVG: Input u_i(t) and Output u_o(t) oscilloscope
const W2 = 310;
const H2 = 230;
const wavePaths = computed(() => {
  const c = calc.value;
  const N = 180;
  const uiPts: string[] = [];
  const uoIdealPts: string[] = [];
  const uoPts: string[] = [];
  const uScale = Math.max(c.uoIdealPeak * 1.15, c.uomPeakV * 1.25, 2.0);
  const sx2 = (i: number) => 38 + (i / N) * (W2 - 50);
  const syUi = (val: number) => 56 - val * 26;
  const syUo = (vOut: number) => 154 - (vOut / uScale) * 52;

  for (let i = 0; i <= N; i++) {
    const ph = (i / N) * 4 * Math.PI;
    const s = Math.sin(ph);
    const x = sx2(i);
    uiPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syUi(s).toFixed(1)}`);

    // Common emitter inverts phase: u_o = -|Au| * u_i
    const ideal = -c.uoIdealPeak * s;
    const clipped = c.qSaturated
      ? 0
      : Math.max(-c.maxNegV, Math.min(c.maxPosV, ideal));
    uoIdealPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syUo(ideal).toFixed(1)}`);
    uoPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syUo(clipped).toFixed(1)}`);
  }
  return {
    ui: uiPts.join(" "),
    uoIdeal: uoIdealPts.join(" "),
    uo: uoPts.join(" "),
    yClipHi: syUo(c.maxPosV),
    yClipLo: syUo(-c.maxNegV),
  };
});
</script>

<template>
  <div class="ae-lab">
    <div class="ae-head">
      <div>
        <span class="ae-badge">INTERACTIVE LAB · 第2章</span>
        <h4 class="ae-title">共射放大电路静态工作点（Q 点）与失真实验室</h4>
      </div>
      <span class="ae-regime" :class="`is-${calc.statusKind}`">{{ calc.status }}</span>
    </div>

    <div class="ae-presets">
      <button
        v-for="p in presets"
        :key="p.label"
        type="button"
        class="ae-chip"
        @click="applyPreset(p)"
      >
        {{ p.label }}
      </button>
    </div>

    <div class="ae-controls">
      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>电源电压 V<sub>CC</sub></span>
          <strong>{{ vcc.toFixed(1) }} V</strong>
        </span>
        <input v-model.number="vcc" type="range" min="6" max="20" step="0.5" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>基极偏置电阻 R<sub>b</sub></span>
          <strong>{{ rbK }} kΩ</strong>
        </span>
        <input v-model.number="rbK" type="range" min="100" max="900" step="10" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>集电极电阻 R<sub>c</sub></span>
          <strong>{{ rcK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="rcK" type="range" min="1.0" max="6.0" step="0.2" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>负载电阻 R<sub>L</sub></span>
          <strong>{{ rlK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="rlK" type="range" min="0.8" max="20.0" step="0.2" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>电流放大系数 β</span>
          <strong>{{ beta }}</strong>
        </span>
        <input v-model.number="beta" type="range" min="30" max="140" step="5" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>输入正弦幅值 U<sub>im</sub></span>
          <strong>{{ uimMv }} mV</strong>
        </span>
        <input v-model.number="uimMv" type="range" min="5" max="60" step="1" />
      </label>
    </div>

    <div class="ae-grid">
      <div class="ae-panel">
        <div class="ae-panel-label">输出特性族、直流负载线（虚线）与交流负载线（实线）</div>
        <svg :viewBox="`0 0 ${W1} ${H1}`" class="ae-svg" role="img" aria-label="BJT输出特性与交直流负载线">
          <!-- Axes -->
          <line x1="44" y1="196" :x2="W1 - 10" y2="196" class="svg-axis" />
          <line x1="44" y1="18" x2="44" y2="196" class="svg-axis" />
          <!-- Saturation zone highlight -->
          <rect x="44" y="24" :width="Math.max(4, sx1(UCES) - 44)" height="172" class="svg-sat-zone" />

          <!-- Characteristic family -->
          <g v-for="(cv, idx) in ibCurves" :key="idx">
            <path :d="cv.d" fill="none" class="svg-char" />
            <text :x="cv.endX - 2" :y="cv.endY - 3" text-anchor="end" class="svg-mini">
              {{ cv.ibUa.toFixed(0) }}μA
            </text>
          </g>

          <!-- DC load line -->
          <line
            :x1="sx1(0)"
            :y1="sy1(vcc / rcK)"
            :x2="sx1(vcc)"
            :y2="sy1(0)"
            class="svg-dc-line"
          />

          <!-- AC load line -->
          <line
            :x1="sx1(acLine.u1)"
            :y1="sy1(acLine.ic1)"
            :x2="sx1(acLine.u2)"
            :y2="sy1(acLine.ic2)"
            class="svg-ac-line"
          />

          <!-- Dynamic excursion highlight -->
          <line
            v-if="!calc.qSaturated"
            :x1="sx1(acLine.uSwingLo)"
            :y1="sy1(acLine.icSwingHi)"
            :x2="sx1(acLine.uSwingHi)"
            :y2="sy1(acLine.icSwingLo)"
            class="svg-swing"
          />

          <!-- Q point -->
          <line :x1="sx1(calc.uceqV)" :y1="sy1(calc.icqMa)" :x2="sx1(calc.uceqV)" y2="196" class="svg-guide" />
          <line x1="44" :y1="sy1(calc.icqMa)" :x2="sx1(calc.uceqV)" :y2="sy1(calc.icqMa)" class="svg-guide" />
          <circle :cx="sx1(calc.uceqV)" :cy="sy1(calc.icqMa)" r="4.8" class="svg-q" />
          <text :x="sx1(calc.uceqV) + 7" :y="sy1(calc.icqMa) - 6" class="svg-q-lbl">
            Q({{ calc.uceqV.toFixed(1) }}V, {{ calc.icqMa.toFixed(2) }}mA)
          </text>

          <!-- Labels -->
          <text x="40" y="22" text-anchor="end" class="svg-tick">i_C(mA)</text>
          <text x="40" :y="sy1(vcc / rcK) + 3" text-anchor="end" class="svg-tick">
            {{ (vcc / rcK).toFixed(1) }}
          </text>
          <text x="40" y="199" text-anchor="end" class="svg-tick">0</text>
          <text :x="sx1(vcc)" y="211" text-anchor="middle" class="svg-tick">V_CC={{ vcc }}V</text>
          <text :x="W1 - 10" y="224" text-anchor="end" class="svg-tick">u_CE (V)</text>
        </svg>
      </div>

      <div class="ae-panel">
        <div class="ae-panel-label">实时反相放大波形：输入 u<sub>i</sub>(t)（上）与输出 u<sub>o</sub>(t)（下）</div>
        <svg :viewBox="`0 0 ${W2} ${H2}`" class="ae-svg" role="img" aria-label="输入与输出失真波形">
          <!-- u_i baseline -->
          <line x1="38" y1="56" :x2="W2 - 10" y2="56" class="svg-axis" />
          <line x1="38" y1="22" x2="38" y2="90" class="svg-axis" />
          <text x="34" y="30" text-anchor="end" class="svg-lbl-ui">u_i</text>
          <text x="34" y="60" text-anchor="end" class="svg-tick">0</text>
          <path :d="wavePaths.ui" fill="none" class="svg-ui" />

          <!-- u_o baseline and clipping rails -->
          <line x1="38" y1="154" :x2="W2 - 10" y2="154" class="svg-axis" />
          <line x1="38" y1="98" x2="38" y2="212" class="svg-axis" />
          <line x1="38" :y1="wavePaths.yClipHi" :x2="W2 - 10" :y2="wavePaths.yClipHi" class="svg-rail-hi" />
          <line x1="38" :y1="wavePaths.yClipLo" :x2="W2 - 10" :y2="wavePaths.yClipLo" class="svg-rail-lo" />
          <text :x="W2 - 12" :y="wavePaths.yClipHi - 3" text-anchor="end" class="svg-rail-txt-hi">
            截止上限 +{{ calc.maxPosV.toFixed(2) }}V
          </text>
          <text :x="W2 - 12" :y="wavePaths.yClipLo + 10" text-anchor="end" class="svg-rail-txt-lo">
            饱和下限 -{{ calc.maxNegV.toFixed(2) }}V
          </text>
          <text x="34" y="110" text-anchor="end" class="svg-lbl-uo">u_o</text>
          <text x="34" y="157" text-anchor="end" class="svg-tick">0</text>

          <!-- Ideal unclipped ghost & actual clipped output -->
          <path :d="wavePaths.uoIdeal" fill="none" class="svg-uo-ghost" />
          <path :d="wavePaths.uo" fill="none" class="svg-uo" />
          <text :x="W2 - 12" y="224" text-anchor="end" class="svg-tick">t（反相 180°）</text>
        </svg>
      </div>
    </div>

    <div class="ae-metrics">
      <div class="ae-metric">
        <span>静态电流 I<sub>BQ</sub> / I<sub>CQ</sub></span>
        <strong>{{ calc.ibqUa.toFixed(1) }} μA / {{ calc.icqMa.toFixed(2) }} mA</strong>
      </div>
      <div class="ae-metric">
        <span>交流等效负载 R<sub>L</sub>′ = R<sub>c</sub> ∥ R<sub>L</sub></span>
        <strong>{{ calc.rlPrimeK.toFixed(2) }} kΩ</strong>
      </div>
      <div class="ae-metric">
        <span>小信号电压增益 A<sub>u</sub></span>
        <strong>{{ calc.au.toFixed(1) }}</strong>
      </div>
      <div class="ae-metric">
        <span>最大不失真输出 U<sub>om</sub>（有效值）</span>
        <strong>{{ calc.uomRmsV.toFixed(2) }} V (峰值 {{ calc.uomPeakV.toFixed(2) }} V)</strong>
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

  &.is-warn {
    border-color: #c27803;
    background: rgb(194 120 3 / 12%);
    color: #c27803;
  }

  &.is-err {
    border-color: #c83e37;
    background: rgb(200 62 55 / 12%);
    color: #c83e37;
  }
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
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
  margin-bottom: 0.4rem;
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
.svg-sat-zone { fill: #c83e37; opacity: 0.1; }
.svg-char { stroke: var(--vp-c-text-mute); stroke-width: 1; opacity: 0.45; }
.svg-dc-line { stroke: var(--vp-c-text-mute); stroke-width: 1.4; stroke-dasharray: 5 3; }
.svg-ac-line { stroke: var(--vp-c-accent); stroke-width: 1.8; }
.svg-swing { stroke: #1e7a56; stroke-width: 3.6; stroke-linecap: round; opacity: 0.85; }
.svg-guide { stroke: var(--vp-c-border); stroke-width: 1; stroke-dasharray: 3 3; }
.svg-q { fill: #c83e37; stroke: var(--vp-c-bg); stroke-width: 1.5; }
.svg-q-lbl { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 9px; font-weight: 700; }
.svg-ui { stroke: var(--vp-c-accent); stroke-width: 2; }
.svg-uo-ghost { stroke: var(--vp-c-text-mute); stroke-width: 1.1; stroke-dasharray: 3 3; opacity: 0.55; }
.svg-uo { stroke: #1e7a56; stroke-width: 2.3; }
.svg-rail-hi { stroke: #c27803; stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.8; }
.svg-rail-lo { stroke: #c83e37; stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.8; }
.svg-rail-txt-hi { fill: #c27803; font-family: var(--vp-font-mono); font-size: 8.5px; font-weight: 600; }
.svg-rail-txt-lo { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 8.5px; font-weight: 600; }
.svg-lbl-ui { fill: var(--vp-c-accent); font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 700; }
.svg-lbl-uo { fill: #1e7a56; font-family: var(--vp-font-mono); font-size: 9.5px; font-weight: 700; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 8.8px; }
.svg-mini { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 7.5px; opacity: 0.7; }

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
