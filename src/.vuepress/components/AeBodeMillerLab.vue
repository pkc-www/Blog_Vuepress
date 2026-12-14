<script setup lang="ts">
import { computed, ref } from "vue";

// Common-Emitter Amplifier Frequency Response & Miller Effect Lab
const rSigK = ref(1.0);     // Rs + rbb' effective input resistance (kOhm)
const rBeK = ref(1.5);      // r_b'e (kOhm)
const gmMs = ref(60);       // transconductance g_m (mS)
const rlPrimeK = ref(2.0);  // Rc || RL (kOhm)
const c1Uf = ref(10);       // input coupling cap C1 (uF)
const cBePf = ref(80);      // junction cap C_b'e (pF)
const cBcPf = ref(5);       // collector-base cap C_b'c (pF)

interface Preset {
  label: string;
  rSigK: number;
  rBeK: number;
  gmMs: number;
  rlPrimeK: number;
  c1Uf: number;
  cBePf: number;
  cBcPf: number;
}

const presets: Preset[] = [
  { label: "典型音频共射级", rSigK: 1.0, rBeK: 1.5, gmMs: 60, rlPrimeK: 2.0, c1Uf: 10, cBePf: 80, cBcPf: 5 },
  { label: "高增益强密勒效应（f_H 骤降）", rSigK: 1.2, rBeK: 1.5, gmMs: 100, rlPrimeK: 4.5, c1Uf: 10, cBePf: 80, cBcPf: 8 },
  { label: "低频耦合电容偏小（f_L 升高）", rSigK: 1.0, rBeK: 1.5, gmMs: 60, rlPrimeK: 2.0, c1Uf: 0.47, cBePf: 80, cBcPf: 5 },
  { label: "宽带高速高频管（小 C_b'c）", rSigK: 0.3, rBeK: 1.2, gmMs: 70, rlPrimeK: 1.2, c1Uf: 22, cBePf: 15, cBcPf: 1.0 },
];

const applyPreset = (p: Preset): void => {
  rSigK.value = p.rSigK;
  rBeK.value = p.rBeK;
  gmMs.value = p.gmMs;
  rlPrimeK.value = p.rlPrimeK;
  c1Uf.value = p.c1Uf;
  cBePf.value = p.cBePf;
  cBcPf.value = p.cBcPf;
};

const calc = computed(() => {
  const Rs = rSigK.value * 1e3;       // Ohm
  const rbe = rBeK.value * 1e3;       // Ohm
  const gm = gmMs.value * 1e-3;       // S
  const RLp = rlPrimeK.value * 1e3;   // Ohm
  const C1 = c1Uf.value * 1e-6;       // F
  const Cbe = cBePf.value * 1e-12;    // F
  const Cbc = cBcPf.value * 1e-12;    // F

  // Midband voltage gain A_um = -(r_b'e / (Rs + r_b'e)) * g_m * R_L'
  const kGain = gm * RLp; // |K| = g_m * R_L'
  const aumMag = (rbe / (Rs + rbe)) * kGain;
  const aumDb = 20 * Math.log10(Math.max(aumMag, 1e-6));

  // Lower cutoff frequency f_L = 1 / [2*pi*(Rs + r_b'e)*C1]
  const fL = 1 / (2 * Math.PI * (Rs + rbe) * C1);

  // Miller capacitance C_M' = (1 + g_m * R_L') * C_b'c
  const cMillerPf = (1 + kGain) * cBcPf.value;
  const cPiPrimePf = cBePf.value + cMillerPf;
  const rPar = (Rs * rbe) / (Rs + rbe);
  const fH = 1 / (2 * Math.PI * rPar * (cPiPrimePf * 1e-12));
  const fHNoMiller = 1 / (2 * Math.PI * rPar * (Cbe + Cbc));
  const bw = Math.max(0, fH - fL);
  const gbwMhz = (aumMag * bw) / 1e6;

  return {
    kGain,
    aumMag,
    aumDb,
    fL,
    fH,
    fHNoMiller,
    cMillerPf,
    cPiPrimePf,
    bw,
    gbwMhz,
    millerRatio: cMillerPf / Math.max(cPiPrimePf, 1e-6),
  };
});

const fmtFreq = (hz: number): string => {
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(2)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(2)} kHz`;
  return `${hz.toFixed(1)} Hz`;
};

// Bode Plot SVG geometry: log10(f) from 0 (1 Hz) to 8 (100 MHz)
const W = 620;
const H_MAG = 178;
const H_PH = 128;
const LOG_MIN = 0;
const LOG_MAX = 8;
const sx = (logF: number): number => 56 + ((logF - LOG_MIN) / (LOG_MAX - LOG_MIN)) * (W - 76);

const bode = computed(() => {
  const c = calc.value;
  const dbMax = Math.ceil((c.aumDb + 8) / 10) * 10;
  const dbMin = dbMax - 60;
  const syMag = (db: number): number => {
    const clamped = Math.max(dbMin, Math.min(dbMax, db));
    return 18 + ((dbMax - clamped) / (dbMax - dbMin)) * (H_MAG - 40);
  };
  // Phase: -90 deg down to -270 deg (since midband is -180 deg)
  const syPh = (deg: number): number => 14 + ((-90 - deg) / 180) * (H_PH - 34);

  const N = 260;
  const magExact: string[] = [];
  const magNoMiller: string[] = [];
  const phExact: string[] = [];

  for (let i = 0; i <= N; i++) {
    const lf = LOG_MIN + (i / N) * (LOG_MAX - LOG_MIN);
    const f = Math.pow(10, lf);
    const x = sx(lf);

    const lowLoss = 1 / Math.hypot(1, c.fL / f);
    const hiLoss = 1 / Math.hypot(1, f / c.fH);
    const hiNoM = 1 / Math.hypot(1, f / c.fHNoMiller);

    const db = c.aumDb + 20 * Math.log10(Math.max(lowLoss * hiLoss, 1e-6));
    const dbNoM = c.aumDb + 20 * Math.log10(Math.max(lowLoss * hiNoM, 1e-6));
    const ph = -180 + (Math.atan(c.fL / f) - Math.atan(f / c.fH)) * (180 / Math.PI);

    magExact.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syMag(db).toFixed(1)}`);
    magNoMiller.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syMag(dbNoM).toFixed(1)}`);
    phExact.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${syPh(ph).toFixed(1)}`);
  }

  // Asymptote polyline
  const lfL = Math.max(LOG_MIN, Math.min(LOG_MAX, Math.log10(c.fL)));
  const lfH = Math.max(LOG_MIN, Math.min(LOG_MAX, Math.log10(c.fH)));
  const asymPts = [
    `${sx(LOG_MIN).toFixed(1)},${syMag(c.aumDb - 20 * (lfL - LOG_MIN)).toFixed(1)}`,
    `${sx(lfL).toFixed(1)},${syMag(c.aumDb).toFixed(1)}`,
    `${sx(lfH).toFixed(1)},${syMag(c.aumDb).toFixed(1)}`,
    `${sx(LOG_MAX).toFixed(1)},${syMag(c.aumDb - 20 * (LOG_MAX - lfH)).toFixed(1)}`,
  ].join(" ");

  const dbTicks: number[] = [];
  for (let d = dbMin; d <= dbMax; d += 20) dbTicks.push(d);

  return {
    magExact: magExact.join(" "),
    magNoMiller: magNoMiller.join(" "),
    phExact: phExact.join(" "),
    asymPts,
    dbTicks,
    syMag,
    syPh,
    xL: sx(lfL),
    xH: sx(lfH),
    yMid: syMag(c.aumDb),
    y3dB: syMag(c.aumDb - 3),
  };
});

const decades = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const decLabel = (d: number): string =>
  d === 0 ? "1Hz" : d === 3 ? "1k" : d === 6 ? "1M" : d === 8 ? "100M" : `10^${d}`;
</script>

<template>
  <div class="ae-lab">
    <div class="ae-head">
      <div>
        <span class="ae-badge">INTERACTIVE LAB · 第4章</span>
        <h4 class="ae-title">共射放大电路全频段波特图与密勒效应实验室</h4>
      </div>
      <span class="ae-regime">C<sub>M</sub>′ 占比 {{ (calc.millerRatio * 100).toFixed(0) }}%</span>
    </div>

    <div class="ae-presets">
      <button v-for="p in presets" :key="p.label" type="button" class="ae-chip" @click="applyPreset(p)">
        {{ p.label }}
      </button>
    </div>

    <div class="ae-controls">
      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>信号源等效内阻 R<sub>s</sub>′</span>
          <strong>{{ rSigK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="rSigK" type="range" min="0.1" max="5.0" step="0.1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>跨导 g<sub>m</sub></span>
          <strong>{{ gmMs }} mS</strong>
        </span>
        <input v-model.number="gmMs" type="range" min="15" max="150" step="5" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>交流负载 R<sub>L</sub>′</span>
          <strong>{{ rlPrimeK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="rlPrimeK" type="range" min="0.5" max="8.0" step="0.1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>耦合电容 C<sub>1</sub>（决定 f<sub>L</sub>）</span>
          <strong>{{ c1Uf.toFixed(2) }} μF</strong>
        </span>
        <input v-model.number="c1Uf" type="range" min="0.1" max="47" step="0.1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>发射结电容 C<sub>b′e</sub></span>
          <strong>{{ cBePf }} pF</strong>
        </span>
        <input v-model.number="cBePf" type="range" min="10" max="200" step="5" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>集电结电容 C<sub>b′c</sub>（被密勒放大！）</span>
          <strong>{{ cBcPf.toFixed(1) }} pF</strong>
        </span>
        <input v-model.number="cBcPf" type="range" min="0.5" max="15" step="0.5" />
      </label>
    </div>

    <div class="ae-panel">
      <div class="ae-panel-label">
        幅频特性 20lg|A<sub>u</sub>|（实线含密勒效应 · 淡虚线忽略密勒效应 · 橙虚线折线近似）
      </div>
      <svg :viewBox="`0 0 ${W} ${H_MAG}`" class="ae-svg" role="img" aria-label="幅频波特图">
        <!-- Vertical decade grid -->
        <g v-for="d in decades" :key="d">
          <line :x1="sx(d)" y1="14" :x2="sx(d)" :y2="H_MAG - 22" class="svg-grid" />
          <text :x="sx(d)" :y="H_MAG - 7" text-anchor="middle" class="svg-tick">{{ decLabel(d) }}</text>
        </g>
        <!-- Horizontal dB ticks -->
        <g v-for="db in bode.dbTicks" :key="db">
          <line x1="56" :y1="bode.syMag(db)" :x2="W - 20" :y2="bode.syMag(db)" class="svg-grid" />
          <text x="50" :y="bode.syMag(db) + 3" text-anchor="end" class="svg-tick">{{ db }}dB</text>
        </g>

        <!-- -3dB reference -->
        <line x1="56" :y1="bode.y3dB" :x2="W - 20" :y2="bode.y3dB" class="svg-3db" />
        <!-- Cutoff vertical guides -->
        <line :x1="bode.xL" y1="14" :x2="bode.xL" :y2="H_MAG - 22" class="svg-cut" />
        <line :x1="bode.xH" y1="14" :x2="bode.xH" :y2="H_MAG - 22" class="svg-cut" />

        <!-- Curves -->
        <path :d="bode.magNoMiller" fill="none" class="svg-nomiller" />
        <polyline :points="bode.asymPts" fill="none" class="svg-asym" />
        <path :d="bode.magExact" fill="none" class="svg-mag" />

        <!-- Cutoff dots -->
        <circle :cx="bode.xL" :cy="bode.y3dB" r="3.8" class="svg-dot" />
        <circle :cx="bode.xH" :cy="bode.y3dB" r="3.8" class="svg-dot" />
        <text :x="bode.xL + 5" :y="bode.y3dB + 14" class="svg-lbl">f_L={{ fmtFreq(calc.fL) }}</text>
        <text :x="bode.xH - 5" :y="bode.y3dB + 14" text-anchor="end" class="svg-lbl">f_H={{ fmtFreq(calc.fH) }}</text>
      </svg>

      <div class="ae-panel-label" style="margin-top: 0.55rem;">相频特性 φ(f)（中频反相 −180°，低频超前、高频滞后）</div>
      <svg :viewBox="`0 0 ${W} ${H_PH}`" class="ae-svg" role="img" aria-label="相频波特图">
        <g v-for="d in decades" :key="d">
          <line :x1="sx(d)" y1="10" :x2="sx(d)" :y2="H_PH - 20" class="svg-grid" />
          <text :x="sx(d)" :y="H_PH - 6" text-anchor="middle" class="svg-tick">{{ decLabel(d) }}</text>
        </g>
        <g v-for="deg in [-90, -135, -180, -225, -270]" :key="deg">
          <line x1="56" :y1="bode.syPh(deg)" :x2="W - 20" :y2="bode.syPh(deg)" class="svg-grid" />
          <text x="50" :y="bode.syPh(deg) + 3" text-anchor="end" class="svg-tick">{{ deg }}°</text>
        </g>
        <line :x1="bode.xL" y1="10" :x2="bode.xL" :y2="H_PH - 20" class="svg-cut" />
        <line :x1="bode.xH" y1="10" :x2="bode.xH" :y2="H_PH - 20" class="svg-cut" />
        <path :d="bode.phExact" fill="none" class="svg-ph" />
      </svg>

      <p class="ae-note">
        <strong>密勒倍增效应直觉：</strong>尽管 C<sub>b′c</sub> 仅 {{ cBcPf.toFixed(1) }} pF，但经级内增益
        <code>(1 + g<sub>m</sub>R<sub>L</sub>′) = {{ (1 + calc.kGain).toFixed(1) }}</code> 倍折合到输入端后，等效密勒电容高达
        <code>{{ calc.cMillerPf.toFixed(0) }} pF</code>，使上限截止频率 f<sub>H</sub> 从 {{ fmtFreq(calc.fHNoMiller) }} 骤降至
        <strong>{{ fmtFreq(calc.fH) }}</strong>！
      </p>
    </div>

    <div class="ae-metrics">
      <div class="ae-metric">
        <span>中频增益 |A<sub>um</sub>|</span>
        <strong>{{ calc.aumMag.toFixed(1) }} ({{ calc.aumDb.toFixed(1) }} dB)</strong>
      </div>
      <div class="ae-metric">
        <span>等效密勒电容 C<sub>M</sub>′</span>
        <strong>{{ calc.cMillerPf.toFixed(1) }} pF (总 {{ calc.cPiPrimePf.toFixed(0) }} pF)</strong>
      </div>
      <div class="ae-metric">
        <span>下限 / 上限频率 f<sub>L</sub> / f<sub>H</sub></span>
        <strong>{{ fmtFreq(calc.fL) }} / {{ fmtFreq(calc.fH) }}</strong>
      </div>
      <div class="ae-metric">
        <span>增益带宽积 |A<sub>um</sub>|·BW</span>
        <strong>{{ calc.gbwMhz.toFixed(2) }} MHz</strong>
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
.svg-3db { stroke: #c27803; stroke-width: 1; stroke-dasharray: 4 3; opacity: 0.75; }
.svg-cut { stroke: #c83e37; stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.7; }
.svg-nomiller { stroke: var(--vp-c-text-mute); stroke-width: 1.4; stroke-dasharray: 5 4; opacity: 0.65; }
.svg-asym { stroke: #c27803; stroke-width: 1.3; stroke-dasharray: 3 3; opacity: 0.85; }
.svg-mag { stroke: var(--vp-c-accent); stroke-width: 2.3; }
.svg-ph { stroke: #1e7a56; stroke-width: 2.1; }
.svg-dot { fill: #c83e37; stroke: var(--vp-c-bg); stroke-width: 1.3; }
.svg-tick { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 8.8px; }
.svg-lbl { fill: #c83e37; font-family: var(--vp-font-mono); font-size: 9px; font-weight: 700; }

.ae-note {
  margin: 0.5rem 0 0 !important;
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
