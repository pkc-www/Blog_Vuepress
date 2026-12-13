<script setup lang="ts">
import { computed, ref } from "vue";

const vdd = ref(5.0);     // Supply voltage (V)
const ratio = ref(1.0);   // beta_n / beta_p
const vth = ref(1.0);     // |V_thN| = |V_thP| (V)
const viProbe = ref(2.5); // Interactive input voltage probe (V)
const clPf = ref(20);     // Load capacitance (pF)
const freqMhz = ref(25);  // Switching frequency (MHz)

interface Preset {
  label: string;
  vdd: number;
  ratio: number;
  vth: number;
  vi: number;
  cl: number;
  f: number;
}

const presets: Preset[] = [
  { label: "标准对称 CMOS (5V)", vdd: 5.0, ratio: 1.0, vth: 1.0, vi: 2.5, cl: 20, f: 25 },
  { label: "低压 1.8V 工艺", vdd: 1.8, ratio: 1.0, vth: 0.45, vi: 0.9, cl: 10, f: 50 },
  { label: "NMOS 偏强 (βn/βp=3)", vdd: 5.0, ratio: 3.0, vth: 1.0, vi: 2.0, cl: 20, f: 25 },
  { label: "PMOS 偏强 (βn/βp=0.33)", vdd: 5.0, ratio: 0.33, vth: 1.0, vi: 3.0, cl: 20, f: 25 },
  { label: "高频大负载动态功耗", vdd: 5.0, ratio: 1.0, vth: 1.0, vi: 2.5, cl: 80, f: 80 },
];

const applyPreset = (p: Preset): void => {
  vdd.value = p.vdd;
  ratio.value = p.ratio;
  vth.value = p.vth;
  viProbe.value = p.vi;
  clPf.value = p.cl;
  freqMhz.value = p.f;
};

// Clamp Vth safely below 0.42 * VDD and viProbe inside [0, VDD]
const vthEff = computed(() => Math.min(vth.value, vdd.value * 0.42));
const viClamped = computed(() => Math.min(vdd.value, Math.max(0, viProbe.value)));

// Shichman-Hodges MOSFET drain current with mild channel-length modulation (lambda = 0.04 V^-1)
const LAMBDA = 0.04;
const KP_UNIT = 1.0; // mA/V^2 normalized scale for PMOS

const iNmos = (vgs: number, vds: number, vt: number, kn: number): number => {
  if (vgs <= vt) return 0;
  const vov = vgs - vt;
  if (vds < vov) {
    return kn * (vov * vds - 0.5 * vds * vds) * (1 + LAMBDA * vds);
  }
  return 0.5 * kn * vov * vov * (1 + LAMBDA * vds);
};

const iPmos = (vsg: number, vsd: number, vt: number, kp: number): number => {
  if (vsg <= vt) return 0;
  const vov = vsg - vt;
  if (vsd < vov) {
    return kp * (vov * vsd - 0.5 * vsd * vsd) * (1 + LAMBDA * vsd);
  }
  return 0.5 * kp * vov * vov * (1 + LAMBDA * vsd);
};

// Solve V_O(V_I) by bisection where I_NMOS(V_I, V_O) = I_PMOS(V_DD - V_I, V_DD - V_O)
const solvePoint = (vi: number, Vdd: number, vt: number, kr: number) => {
  const kp = KP_UNIT;
  const kn = KP_UNIT * kr;

  if (vi <= vt) {
    return { vo: Vdd, id: 0, nState: "截止", pState: "线性导通", region: "AB 段（高电平保持）" };
  }
  if (vi >= Vdd - vt) {
    return { vo: 0, id: 0, nState: "线性导通", pState: "截止", region: "EF 段（低电平保持）" };
  }

  let lo = 0;
  let hi = Vdd;
  for (let iter = 0; iter < 36; iter++) {
    const mid = 0.5 * (lo + hi);
    const diff = iNmos(vi, mid, vt, kn) - iPmos(Vdd - vi, Vdd - mid, vt, kp);
    // As V_O increases, I_NMOS increases and I_PMOS decreases -> diff is strictly increasing in V_O
    if (diff > 0) hi = mid;
    else lo = mid;
  }
  const vo = 0.5 * (lo + hi);
  const id = iNmos(vi, vo, vt, kn);
  const nSat = vo >= vi - vt;
  const pSat = Vdd - vo >= Vdd - vi - vt;

  let region = "CD 段（双管饱和转折）";
  if (nSat && !pSat) region = "BC 段（NMOS饱和 / PMOS线性）";
  else if (!nSat && pSat) region = "DE 段（NMOS线性 / PMOS饱和）";

  return {
    vo,
    id,
    nState: nSat ? "饱和放大" : "线性导通",
    pState: pSat ? "饱和放大" : "线性导通",
    region,
  };
};

const curveData = computed(() => {
  const Vdd = vdd.value;
  const vt = vthEff.value;
  const kr = ratio.value;
  const N = 220;
  const vis: number[] = [];
  const vos: number[] = [];
  const ids: number[] = [];
  let idMax = 0.01;

  for (let i = 0; i <= N; i++) {
    const vi = (Vdd * i) / N;
    const pt = solvePoint(vi, Vdd, vt, kr);
    vis.push(vi);
    vos.push(pt.vo);
    ids.push(pt.id);
    if (pt.id > idMax) idMax = pt.id;
  }

  // Exact analytical switch threshold V_M (ignoring mild lambda shift)
  const sqrtKr = Math.sqrt(kr);
  const vm = (Vdd - vt + sqrtKr * vt) / (1 + sqrtKr);

  // Numerical slope dVo/dVi = -1 points for V_IL, V_OH, V_IH, V_OL
  let vil = vt;
  let voh = Vdd;
  let vih = Vdd - vt;
  let vol = 0;
  for (let i = 1; i < N; i++) {
    const slope = (vos[i + 1] - vos[i - 1]) / (vis[i + 1] - vis[i - 1]);
    if (slope <= -1) {
      vil = vis[i];
      voh = vos[i];
      break;
    }
  }
  for (let i = N - 1; i >= 1; i--) {
    const slope = (vos[i + 1] - vos[i - 1]) / (vis[i + 1] - vis[i - 1]);
    if (slope <= -1) {
      vih = vis[i];
      vol = vos[i];
      break;
    }
  }

  const nmL = Math.max(0, vil - vol);
  const nmH = Math.max(0, voh - vih);

  return { vis, vos, ids, idMax, vm, vil, voh, vih, vol, nmL, nmH };
});

const probe = computed(() => solvePoint(viClamped.value, vdd.value, vthEff.value, ratio.value));

// Dynamic power P_D = C_L * V_DD^2 * f (mW)
const dynPowerMw = computed(() => clPf.value * 1e-12 * vdd.value * vdd.value * freqMhz.value * 1e6 * 1e3);

// SVG geometry for VTC + Shoot-through current
const W = 370;
const H = 248;
const gx = (v: number): number => 42 + (v / vdd.value) * (W - 60);
const gy = (v: number): number => H - 30 - (v / vdd.value) * (H - 48);
const giy = (id: number): number => H - 30 - (id / (curveData.value.idMax * 1.15)) * (H - 58);

const vtcPath = computed(() =>
  curveData.value.vis
    .map((vi, i) => `${i === 0 ? "M" : "L"}${gx(vi).toFixed(1)},${gy(curveData.value.vos[i]).toFixed(1)}`)
    .join(" ")
);

const idPath = computed(() => {
  const { vis, ids } = curveData.value;
  const pts = vis.map((vi, i) => `${i === 0 ? "M" : "L"}${gx(vi).toFixed(1)},${giy(ids[i]).toFixed(1)}`);
  return pts.join(" ");
});

const idAreaPath = computed(() => `${idPath.value} L${gx(vdd.value).toFixed(1)},${H - 30} L${gx(0).toFixed(1)},${H - 30} Z`);

const stateCls = (s: string): string => {
  if (s === "截止") return "is-off";
  if (s === "饱和放大") return "is-sat";
  return "is-lin";
};
</script>

<template>
  <div class="de-lab">
    <div class="de-head">
      <div>
        <span class="de-badge">交互实验 · INTERACTIVE LAB</span>
        <h4 class="de-title">CMOS 反相器电压传输特性（VTC）、穿透电流与动态功耗实验室</h4>
      </div>
      <span class="de-regime">{{ probe.region }}</span>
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
    </div>

    <div class="de-controls">
      <label class="de-slider">
        <span class="de-slider-row">
          <span>探测输入电压 V<sub>I</sub></span>
          <strong>{{ viClamped.toFixed(2) }} V</strong>
        </span>
        <input v-model.number="viProbe" type="range" min="0" :max="vdd" step="0.02" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>电源电压 V<sub>DD</sub></span>
          <strong>{{ vdd.toFixed(1) }} V</strong>
        </span>
        <input v-model.number="vdd" type="range" min="1.8" max="5.0" step="0.1" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>跨导比 β<sub>n</sub> / β<sub>p</sub>（调控 V<sub>M</sub>）</span>
          <strong>{{ ratio.toFixed(2) }}</strong>
        </span>
        <input v-model.number="ratio" type="range" min="0.25" max="4.0" step="0.05" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>阈值电压 |V<sub>th</sub>|</span>
          <strong>{{ vthEff.toFixed(2) }} V</strong>
        </span>
        <input v-model.number="vth" type="range" min="0.4" max="1.4" step="0.05" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>负载电容 C<sub>L</sub></span>
          <strong>{{ clPf }} pF</strong>
        </span>
        <input v-model.number="clPf" type="range" min="5" max="100" step="5" />
      </label>

      <label class="de-slider">
        <span class="de-slider-row">
          <span>开关频率 f</span>
          <strong>{{ freqMhz }} MHz</strong>
        </span>
        <input v-model.number="freqMhz" type="range" min="1" max="100" step="1" />
      </label>
    </div>

    <div class="cmos-grid">
      <!-- Left: VTC + Shoot-through current -->
      <div class="de-panel">
        <div class="de-panel-label">电压传输特性 V<sub>O</sub>(V<sub>I</sub>)（实线）与穿透电流 i<sub>D</sub> 尖峰（琥珀色）</div>
        <svg :viewBox="`0 0 ${W} ${H}`" class="de-svg">
          <!-- Noise margin bands -->
          <rect
            :x="gx(0)"
            y="18"
            :width="Math.max(0, gx(curveData.vil) - gx(0))"
            :height="H - 48"
            class="svg-nm-l"
          />
          <rect
            :x="gx(curveData.vih)"
            y="18"
            :width="Math.max(0, gx(vdd) - gx(curveData.vih))"
            :height="H - 48"
            class="svg-nm-h"
          />
          <!-- Unity line Vo = Vi -->
          <line :x1="gx(0)" :y1="gy(0)" :x2="gx(vdd)" :y2="gy(vdd)" class="svg-diag" />

          <!-- Axes -->
          <line x1="42" :y1="H - 30" :x2="W - 14" :y2="H - 30" class="svg-axis" />
          <line x1="42" y1="16" x2="42" :y2="H - 30" class="svg-axis" />

          <!-- V_IL and V_IH guides -->
          <line :x1="gx(curveData.vil)" y1="18" :x2="gx(curveData.vil)" :y2="H - 30" class="svg-guide" />
          <line :x1="gx(curveData.vih)" y1="18" :x2="gx(curveData.vih)" :y2="H - 30" class="svg-guide" />
          <text :x="gx(curveData.vil)" y="14" class="svg-tick-g" text-anchor="middle">V_IL</text>
          <text :x="gx(curveData.vih)" y="14" class="svg-tick-g" text-anchor="middle">V_IH</text>

          <!-- Shoot-through current spike -->
          <path :d="idAreaPath" class="svg-id-area" />
          <path :d="idPath" fill="none" class="svg-id-line" />

          <!-- VTC Curve -->
          <path :d="vtcPath" fill="none" class="svg-vtc" />

          <!-- Interactive Probe line & dot -->
          <line :x1="gx(viClamped)" y1="18" :x2="gx(viClamped)" :y2="H - 30" class="svg-probe-line" />
          <circle :cx="gx(viClamped)" :cy="gy(probe.vo)" r="4.8" class="svg-dot" />
          <circle :cx="gx(viClamped)" :cy="giy(probe.id)" r="3.6" class="svg-dot-id" />

          <!-- Axis ticks -->
          <text x="36" :y="gy(vdd) + 4" class="svg-tick" text-anchor="end">{{ vdd.toFixed(1) }}V</text>
          <text x="36" :y="gy(vdd / 2) + 4" class="svg-tick" text-anchor="end">{{ (vdd / 2).toFixed(1) }}</text>
          <text x="36" :y="H - 26" class="svg-tick" text-anchor="end">0</text>
          <text :x="gx(curveData.vm)" :y="H - 12" class="svg-tick-vm" text-anchor="middle">
            V_M={{ curveData.vm.toFixed(2) }}V
          </text>
          <text :x="W - 14" :y="H - 12" class="svg-tick" text-anchor="end">V_I ({{ vdd.toFixed(1) }}V)</text>
        </svg>
      </div>

      <!-- Right: Live MOSFET status + Noise Margin & Power visual -->
      <div class="de-panel cmos-side">
        <div class="de-panel-label">实时管态与噪声容限分布（当前 V<sub>I</sub> = {{ viClamped.toFixed(2) }} V）</div>

        <div class="mos-cards">
          <div class="mos-card" :class="stateCls(probe.pState)">
            <span class="mos-name">T<sub>1</sub>（上拉 PMOS）</span>
            <strong>{{ probe.pState }}</strong>
            <small>V<sub>SG</sub> = {{ (vdd - viClamped).toFixed(2) }} V</small>
          </div>
          <div class="mos-card" :class="stateCls(probe.nState)">
            <span class="mos-name">T<sub>2</sub>（下拉 NMOS）</span>
            <strong>{{ probe.nState }}</strong>
            <small>V<sub>GS</sub> = {{ viClamped.toFixed(2) }} V</small>
          </div>
        </div>

        <div class="nm-bar-block">
          <div class="nm-title">
            <span>输入逻辑电平分区（0 → {{ vdd.toFixed(1) }} V）</span>
            <strong>V<sub>O</sub> = {{ probe.vo.toFixed(2) }} V</strong>
          </div>
          <div class="nm-bar">
            <div
              class="nm-seg is-low"
              :style="{ width: `${(curveData.vil / vdd) * 100}%` }"
              title="低电平有效区 [0, V_IL]"
            >
              0区
            </div>
            <div
              class="nm-seg is-mid"
              :style="{ width: `${Math.max(4, ((curveData.vih - curveData.vil) / vdd) * 100)}%` }"
              title="不定区 [V_IL, V_IH]"
            >
              不定
            </div>
            <div
              class="nm-seg is-high"
              :style="{ width: `${((vdd - curveData.vih) / vdd) * 100}%` }"
              title="高电平有效区 [V_IH, V_DD]"
            >
              1区
            </div>
          </div>
          <div class="nm-legend">
            <span>NM<sub>L</sub> = {{ curveData.nmL.toFixed(2) }} V</span>
            <span>NM<sub>H</sub> = {{ curveData.nmH.toFixed(2) }} V</span>
          </div>
        </div>

        <div class="power-note">
          <div>
            <strong>稳态静态功耗 ≈ 0</strong>（AB / EF 段总有一管截止）；仅在
            <code>V<sub>I</sub> ≈ V<sub>M</sub></code> 翻转瞬间产生穿透电流尖峰（当前
            <code>{{ (probe.id / Math.max(0.01, curveData.idMax) * 100).toFixed(0) }}%</code> 峰值）。
          </div>
          <div>
            动态功耗 <code>P<sub>D</sub> = C<sub>L</sub>V<sub>DD</sub>²f = {{ dynPowerMw.toFixed(2) }} mW</code>（降压收益按平方放大！）。
          </div>
        </div>
      </div>
    </div>

    <div class="de-metrics">
      <div class="de-metric">
        <span>转换阈值 V<sub>M</sub></span>
        <strong>{{ curveData.vm.toFixed(2) }} V</strong>
      </div>
      <div class="de-metric">
        <span>V<sub>IL</sub> / V<sub>IH</sub></span>
        <strong>{{ curveData.vil.toFixed(2) }} / {{ curveData.vih.toFixed(2) }} V</strong>
      </div>
      <div class="de-metric">
        <span>低 / 高噪声容限</span>
        <strong>{{ curveData.nmL.toFixed(2) }} / {{ curveData.nmH.toFixed(2) }} V</strong>
      </div>
      <div class="de-metric">
        <span>当前输出 V<sub>O</sub></span>
        <strong>{{ probe.vo.toFixed(2) }} V</strong>
      </div>
      <div class="de-metric">
        <span>动态功耗 P<sub>D</sub></span>
        <strong>{{ dynPowerMw.toFixed(2) }} mW</strong>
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

  &:hover {
    border-color: var(--vp-c-accent);
    color: var(--vp-c-accent);
  }
}

.de-controls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem 1rem;
  margin-bottom: 0.9rem;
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

.cmos-grid {
  display: grid;
  grid-template-columns: 1.15fr 0.95fr;
  gap: 0.8rem;
  margin-bottom: 0.8rem;
}

.de-panel {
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

.svg-nm-l {
  fill: #1e7a56;
  opacity: 0.09;
}

.svg-nm-h {
  fill: var(--vp-c-accent);
  opacity: 0.09;
}

.svg-diag {
  stroke: var(--vp-c-border);
  stroke-width: 1;
  stroke-dasharray: 4 4;
}

.svg-axis {
  stroke: var(--vp-c-text-mute);
  stroke-width: 1.1;
}

.svg-guide {
  stroke: #1e7a56;
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.svg-id-area {
  fill: #c27803;
  opacity: 0.16;
}

.svg-id-line {
  stroke: #c27803;
  stroke-width: 1.8;
}

.svg-vtc {
  stroke: var(--vp-c-accent);
  stroke-width: 2.5;
  stroke-linejoin: round;
}

.svg-probe-line {
  stroke: #c83e37;
  stroke-width: 1.3;
  stroke-dasharray: 3 2;
}

.svg-dot {
  fill: var(--vp-c-accent);
  stroke: var(--vp-c-bg);
  stroke-width: 1.8;
}

.svg-dot-id {
  fill: #c27803;
  stroke: var(--vp-c-bg);
  stroke-width: 1.4;
}

.svg-tick {
  fill: var(--vp-c-text-mute);
  font-family: var(--vp-font-mono);
  font-size: 9.5px;
}

.svg-tick-g {
  fill: #1e7a56;
  font-family: var(--vp-font-mono);
  font-size: 9.5px;
  font-weight: 600;
}

.svg-tick-vm {
  fill: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 9.5px;
  font-weight: 600;
}

.cmos-side {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.mos-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.mos-card {
  padding: 0.5rem 0.6rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);

  .mos-name {
    display: block;
    color: var(--vp-c-text-mute);
    font-size: 0.73rem;
  }

  strong {
    display: block;
    margin: 0.15rem 0 0.1rem;
    font-size: 0.88rem;
  }

  small {
    color: var(--vp-c-text-mute);
    font-family: var(--vp-font-mono);
    font-size: 0.72rem;
  }

  &.is-off strong {
    color: var(--vp-c-text-mute);
  }

  &.is-lin strong {
    color: #1e7a56;
  }

  &.is-sat {
    border-color: rgb(194 120 3 / 50%);
    background: rgb(194 120 3 / 8%);

    strong {
      color: #c27803;
    }
  }
}

.nm-bar-block {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.nm-title {
  display: flex;
  justify-content: space-between;
  font-size: 0.76rem;
  color: var(--vp-c-text-mute);

  strong {
    color: var(--ink);
    font-family: var(--vp-font-mono);
  }
}

.nm-bar {
  display: flex;
  height: 22px;
  overflow: hidden;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  font-family: var(--vp-font-mono);
  font-size: 0.72rem;
  font-weight: 600;
}

.nm-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;

  &.is-low {
    background: rgb(30 122 86 / 18%);
    color: #1e7a56;
  }

  &.is-mid {
    background: rgb(200 62 55 / 16%);
    color: #c83e37;
  }

  &.is-high {
    background: var(--vp-c-accent-soft);
    color: var(--vp-c-accent);
  }
}

.nm-legend {
  display: flex;
  justify-content: space-between;
  color: var(--vp-c-text-mute);
  font-family: var(--vp-font-mono);
  font-size: 0.74rem;
}

.power-note {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-mute);
  font-size: 0.76rem;
  line-height: 1.48;

  strong {
    color: var(--ink);
  }
}

.de-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
  .de-controls,
  .cmos-grid {
    grid-template-columns: 1fr;
  }

  .de-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
