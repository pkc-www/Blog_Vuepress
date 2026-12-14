<script setup lang="ts">
import { computed, ref } from "vue";

type FilterKind = "lpf" | "hpf";
const kind = ref<FilterKind>("lpf");
const rK = ref(10);      // R (kOhm)
const cNf = ref(15.9);   // C (nF) -> f0 ≈ 1 kHz
const aup = ref(1.586);  // Passband gain A_up = 1 + Rf/R1 (1.586 = Butterworth Q=0.707)

interface Preset {
  label: string;
  kind: FilterKind;
  aup: number;
}

const presets: Preset[] = [
  { label: "巴特沃斯最平响应 (A_up=1.586, Q=0.707)", kind: "lpf", aup: 1.586 },
  { label: "贝塞尔过阻尼 (A_up=1.27, Q=0.58)", kind: "lpf", aup: 1.27 },
  { label: "切比雪夫欠阻尼谐振峰 (A_up=2.50, Q=2.0)", kind: "lpf", aup: 2.5 },
  { label: "临界自激边缘 (A_up=2.92, Q=12.5)", kind: "lpf", aup: 2.92 },
  { label: "二阶压控高通 (HPF, 巴特沃斯)", kind: "hpf", aup: 1.586 },
];

const applyPreset = (p: Preset): void => {
  kind.value = p.kind;
  aup.value = p.aup;
};

const calc = computed(() => {
  const R = rK.value * 1e3;
  const C = cNf.value * 1e-9;
  const f0 = 1 / (2 * Math.PI * R * C);
  const A = aup.value;
  const unstable = A >= 3.0;
  const Q = unstable ? Infinity : 1 / (3 - A);
  const aupDb = 20 * Math.log10(A);
  const rfRatio = Math.max(0, A - 1);
  // Peak gain if Q > 0.707
  let peakDb = aupDb;
  let fPeak = f0;
  if (!unstable && Q > Math.SQRT1_2) {
    const uPeak = Math.sqrt(1 - 1 / (2 * Q * Q));
    const hPeak = (A * Q) / Math.sqrt(1 - 1 / (4 * Q * Q));
    peakDb = 20 * Math.log10(hPeak);
    fPeak = kind.value === "lpf" ? f0 * uPeak : f0 / uPeak;
  }
  let regime = "巴特沃斯临界平坦";
  let kindCls: "ok" | "warn" | "err" = "ok";
  if (unstable) {
    regime = "A_up ≥ 3 自激振荡（不稳定！）";
    kindCls = "err";
  } else if (Q > 1.05) {
    regime = `欠阻尼谐振峰 (Q=${Q.toFixed(2)})`;
    kindCls = "warn";
  } else if (Q < 0.65) {
    regime = `过阻尼缓滚降 (Q=${Q.toFixed(2)})`;
  }
  return { f0, Q, aupDb, rfRatio, peakDb, fPeak, unstable, regime, kindCls };
});

const fmtFreq = (hz: number): string =>
  hz >= 1e3 ? `${(hz / 1e3).toFixed(2)} kHz` : `${hz.toFixed(1)} Hz`;

// Bode plot over normalized frequency u = f / f0 in [0.05 .. 20] (log10(u) in [-1.3 .. +1.3])
const W = 620;
const H = 220;
const U_MIN = -1.5;
const U_MAX = 1.5;
const sx = (lu: number): number => 56 + ((lu - U_MIN) / (U_MAX - U_MIN)) * (W - 76);

const plot = computed(() => {
  const c = calc.value;
  const dbMax = 30;
  const dbMin = -45;
  const sy = (db: number): number => {
    const cl = Math.max(dbMin, Math.min(dbMax, db));
    return 18 + ((dbMax - cl) / (dbMax - dbMin)) * (H - 44);
  };
  const evalCurve = (A: number, k: FilterKind): string => {
    const q = 1 / Math.max(3 - A, 0.04);
    const pts: string[] = [];
    const N = 220;
    for (let i = 0; i <= N; i++) {
      const lu = U_MIN + (i / N) * (U_MAX - U_MIN);
      const u = Math.pow(10, lu);
      // LPF: A / ((1 - u^2) + j u/Q); HPF: A*(-u^2) / ((1 - u^2) + j u/Q)
      const numMag = k === "lpf" ? A : A * u * u;
      const denMag = Math.hypot(1 - u * u, u / q);
      const db = 20 * Math.log10(Math.max(numMag / Math.max(denMag, 1e-6), 1e-6));
      pts.push(`${i === 0 ? "M" : "L"}${sx(lu).toFixed(1)},${sy(db).toFixed(1)}`);
    }
    return pts.join(" ");
  };

  // Reference 1st-order roll-off (-20 dB/dec) vs current 2nd-order (-40 dB/dec)
  const refPts: string[] = [];
  for (let i = 0; i <= 140; i++) {
    const lu = U_MIN + (i / 140) * (U_MAX - U_MIN);
    const u = Math.pow(10, lu);
    const numMag = kind.value === "lpf" ? aup.value : aup.value * u;
    const db = 20 * Math.log10(Math.max(numMag / Math.hypot(1, u), 1e-6));
    refPts.push(`${i === 0 ? "M" : "L"}${sx(lu).toFixed(1)},${sy(db).toFixed(1)}`);
  }

  return {
    main: evalCurve(Math.min(aup.value, 2.96), kind.value),
    butter: evalCurve(1.586, kind.value),
    firstOrder: refPts.join(" "),
    sy,
    xF0: sx(0),
    yPass: sy(c.aupDb),
    yAtF0: sy(c.aupDb + 20 * Math.log10(Math.min(c.Q, 25))),
  };
});

const uTicks = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
const uLabels: Record<string, string> = {
  "-1.5": "0.03f₀",
  "-1": "0.1f₀",
  "-0.5": "0.3f₀",
  "0": "f₀",
  "0.5": "3f₀",
  "1": "10f₀",
  "1.5": "30f₀",
};
</script>

<template>
  <div class="ae-lab">
    <div class="ae-head">
      <div>
        <span class="ae-badge">INTERACTIVE LAB · 第6章</span>
        <h4 class="ae-title">二阶压控电压源（Sallen-Key）有源滤波器实验室</h4>
      </div>
      <span class="ae-regime" :class="`is-${calc.kindCls}`">{{ calc.regime }}</span>
    </div>

    <div class="ae-presets">
      <button v-for="p in presets" :key="p.label" type="button" class="ae-chip" @click="applyPreset(p)">
        {{ p.label }}
      </button>
    </div>

    <div class="ae-controls">
      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>通带增益 A<sub>up</sub> = 1 + R<sub>f</sub>/R<sub>1</sub>（决定 Q）</span>
          <strong>{{ aup.toFixed(3) }}</strong>
        </span>
        <input v-model.number="aup" type="range" min="1.0" max="3.05" step="0.01" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>滤波电阻 R</span>
          <strong>{{ rK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="rK" type="range" min="1" max="100" step="1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>滤波电容 C</span>
          <strong>{{ cNf.toFixed(1) }} nF</strong>
        </span>
        <input v-model.number="cNf" type="range" min="1" max="100" step="0.5" />
      </label>
    </div>

    <div class="ae-panel">
      <div class="ae-panel-label">
        幅频特性 20lg|A<sub>u</sub>(f)|（实线：当前二阶 -40 dB/dec · 绿虚线：巴特沃斯参考 · 灰虚线：一阶 -20 dB/dec）
      </div>
      <svg :viewBox="`0 0 ${W} ${H}`" class="ae-svg" role="img" aria-label="二阶压控电压源有源滤波器幅频曲线">
        <g v-for="u in uTicks" :key="u">
          <line :x1="sx(u)" y1="14" :x2="sx(u)" :y2="H - 24" class="svg-grid" />
          <text :x="sx(u)" :y="H - 8" text-anchor="middle" class="svg-tick">{{ uLabels[String(u)] }}</text>
        </g>
        <g v-for="db in [20, 10, 0, -10, -20, -30, -40]" :key="db">
          <line x1="56" :y1="plot.sy(db)" :x2="W - 20" :y2="plot.sy(db)" class="svg-grid" />
          <text x="50" :y="plot.sy(db) + 3" text-anchor="end" class="svg-tick">{{ db }}dB</text>
        </g>

        <line :x1="plot.xF0" y1="14" :x2="plot.xF0" :y2="H - 24" class="svg-f0" />
        <path :d="plot.firstOrder" fill="none" class="svg-first" />
        <path :d="plot.butter" fill="none" class="svg-butter" />
        <path :d="plot.main" fill="none" class="svg-main" :class="{ 'is-unstable': calc.unstable }" />
        <circle v-if="!calc.unstable" :cx="plot.xF0" :cy="plot.yAtF0" r="4" class="svg-dot" />
        <text :x="plot.xF0 + 6" :y="Math.max(26, Math.min(H - 32, plot.yAtF0 - 4))" class="svg-lbl">
          f₀={{ fmtFreq(calc.f0) }}
        </text>
      </svg>

      <p class="ae-note">
        <strong>正反馈双刃剑：</strong>在等值压控电压源电路中，品质因数 <code>Q = 1 / (3 − A<sub>up</sub>)</code>。
        适当增大 A<sub>up</sub> 可在 f<sub>0</sub> 附近把滚降拐角“顶起”使过渡带更陡（<code>A<sub>up</sub> = 1.586</code> 时 Q = 0.707 最平坦），
        但一旦 <code>A<sub>up</sub> ≥ 3</code>，分母一次项系数变负，电路立即越过稳定边界发生<strong>自激振荡</strong>！
      </p>
    </div>

    <div class="ae-metrics">
      <div class="ae-metric">
        <span>特征频率 f<sub>0</sub> = 1/(2πRC)</span>
        <strong>{{ fmtFreq(calc.f0) }}</strong>
      </div>
      <div class="ae-metric">
        <span>品质因数 Q = 1/(3 − A<sub>up</sub>)</span>
        <strong>{{ calc.unstable ? "∞（自激）" : calc.Q.toFixed(3) }}</strong>
      </div>
      <div class="ae-metric">
        <span>反馈电阻比 R<sub>f</sub> / R<sub>1</sub></span>
        <strong>{{ calc.rfRatio.toFixed(3) }}</strong>
      </div>
      <div class="ae-metric">
        <span>通带 / 峰值增益</span>
        <strong>{{ calc.aupDb.toFixed(1) }} dB / {{ calc.unstable ? "发散" : `${calc.peakDb.toFixed(1)} dB` }}</strong>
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

.ae-panel {
  margin-bottom: 0.8rem;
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

.svg-grid { stroke: var(--vp-c-border); stroke-width: 0.8; opacity: 0.7; }
.svg-f0 { stroke: #c83e37; stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.7; }
.svg-first { stroke: var(--vp-c-text-mute); stroke-width: 1.3; stroke-dasharray: 5 4; opacity: 0.65; }
.svg-butter { stroke: #1e7a56; stroke-width: 1.4; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-main { stroke: var(--vp-c-accent); stroke-width: 2.4; &.is-unstable { stroke: #c83e37; } }
.svg-dot { fill: #c83e37; stroke: var(--vp-c-bg); stroke-width: 1.4; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 8.8px; }
.svg-lbl { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 9.2px; font-weight: 700; }

.ae-note {
  margin: 0.45rem 0 0 !important;
  color: var(--vp-c-text-mute);
  font-size: 0.77rem;
  line-height: 1.5;
  text-align: left !important;

  strong { color: var(--ink); }
}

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
  .ae-controls {
    grid-template-columns: 1fr;
  }

  .ae-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
