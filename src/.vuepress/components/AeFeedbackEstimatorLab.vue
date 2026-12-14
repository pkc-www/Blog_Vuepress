<script setup lang="ts">
import { computed, ref } from "vue";

type Topo = "vs" | "vp" | "cs" | "cp";
const topo = ref<Topo>("vs");
const openGain = ref(2000);   // A (dimensionless for vs/cp, or scaled for vp/cs)
const fbFactor = ref(0.05);   // F (0.005 .. 0.5)
const riK = ref(10);          // Open-loop R_i (kOhm)
const roK = ref(1.0);         // Open-loop R_o (kOhm)
const fhKhz = ref(20);        // Open-loop upper cutoff f_H (kHz)

interface TopoMeta {
  id: Topo;
  name: string;
  gainSym: string;
  fbSym: string;
  stabilizes: string;
  riRule: "mul" | "div";
  roRule: "div" | "mul";
  idealModel: string;
  desc: string;
}

const topoMap: Record<Topo, TopoMeta> = {
  vs: {
    id: "vs",
    name: "电压串联负反馈",
    gainSym: "A_uf = u_o / u_i",
    fbSym: "F_u = u_f / u_o",
    stabilizes: "稳定输出电压 u_o（理想电压源）",
    riRule: "mul",
    roRule: "div",
    idealModel: "电压控制电压源（VCVS）",
    desc: "串联取差使输入电阻大幅提高 (×(1+AF))，电压取样使输出电阻大幅降低 (÷(1+AF))，最适合作为通用电压放大器。",
  },
  vp: {
    id: "vp",
    name: "电压并联负反馈",
    gainSym: "A_rf = u_o / i_i",
    fbSym: "F_g = i_f / u_o",
    stabilizes: "稳定输出电压 u_o（跨阻放大）",
    riRule: "div",
    roRule: "div",
    idealModel: "电流控制电压源（CCVS，如反相比例运放）",
    desc: "并联求和使输入电阻大幅降低 (÷(1+AF))、输出电阻同步降低 (÷(1+AF))，适合电流信号转电压输出（如光电二极管 TIA）。",
  },
  cs: {
    id: "cs",
    name: "电流串联负反馈",
    gainSym: "A_gf = i_o / u_i",
    fbSym: "F_r = u_f / i_o",
    stabilizes: "稳定输出电流 i_o（理想电流源）",
    riRule: "mul",
    roRule: "mul",
    idealModel: "电压控制电流源（VCCS，压控恒流源）",
    desc: "输入电阻提高 (×(1+AF)) 且输出电阻提高 (×(1+AF))，能将输入电压精准变换为与负载无关的恒定电流。",
  },
  cp: {
    id: "cp",
    name: "电流并联负反馈",
    gainSym: "A_if = i_o / i_i",
    fbSym: "F_i = i_f / i_o",
    stabilizes: "稳定输出电流 i_o（电流放大）",
    riRule: "div",
    roRule: "mul",
    idealModel: "电流控制电流源（CCCS）",
    desc: "输入电阻降低 (÷(1+AF)) 便于全部吸入信号源电流，输出电阻提高 (×(1+AF)) 便于向负载稳定输出恒流。",
  },
};

const meta = computed(() => topoMap[topo.value]);

const calc = computed(() => {
  const A = openGain.value;
  const F = fbFactor.value;
  const loop = A * F;
  const depth = 1 + loop;
  const afExact = A / depth;
  const afDeep = 1 / F;
  const relErrPct = (1 / depth) * 100;
  // Gain sensitivity reduction: if A drifts by +20%, Af only drifts by 20% / (1+AF)
  const driftPct = 20 / depth;
  const riF = meta.value.riRule === "mul" ? riK.value * depth : riK.value / depth;
  const roF = meta.value.roRule === "mul" ? roK.value * depth : roK.value / depth;
  const fhF = fhKhz.value * depth;
  const isDeep = depth >= 10;
  return {
    loop,
    depth,
    afExact,
    afDeep,
    relErrPct,
    driftPct,
    riF,
    roF,
    fhF,
    isDeep,
  };
});

const fmtRes = (kOhm: number): string => {
  if (kOhm >= 1000) return `${(kOhm / 1000).toFixed(2)} MΩ`;
  if (kOhm >= 1) return `${kOhm.toFixed(2)} kΩ`;
  return `${(kOhm * 1000).toFixed(1)} Ω`;
};

const fmtFreqK = (khz: number): string =>
  khz >= 1000 ? `${(khz / 1000).toFixed(2)} MHz` : `${khz.toFixed(1)} kHz`;

// Bar chart visual comparing Open-loop vs Closed-loop on log scale
const W = 600;
const H = 172;
const logBar = (val: number, minExp: number, maxExp: number): number => {
  const lv = Math.log10(Math.max(val, Math.pow(10, minExp)));
  const frac = Math.max(0.03, Math.min(1, (lv - minExp) / (maxExp - minExp)));
  return frac * 340;
};

const bars = computed(() => {
  const c = calc.value;
  return [
    {
      label: "输入电阻 R_i → R_if",
      openStr: fmtRes(riK.value),
      closedStr: fmtRes(c.riF),
      wOpen: logBar(riK.value * 1000, 0, 8),
      wClosed: logBar(c.riF * 1000, 0, 8),
      trend: meta.value.riRule === "mul" ? "↑ 增大" : "↓ 减小",
    },
    {
      label: "输出电阻 R_o → R_of",
      openStr: fmtRes(roK.value),
      closedStr: fmtRes(c.roF),
      wOpen: logBar(roK.value * 1000, -1, 7),
      wClosed: logBar(c.roF * 1000, -1, 7),
      trend: meta.value.roRule === "mul" ? "↑ 增大" : "↓ 减小",
    },
    {
      label: "上限带宽 f_H → f_Hf",
      openStr: fmtFreqK(fhKhz.value),
      closedStr: fmtFreqK(c.fhF),
      wOpen: logBar(fhKhz.value, 0, 6),
      wClosed: logBar(c.fhF, 0, 6),
      trend: "↑ 展宽",
    },
  ];
});
</script>

<template>
  <div class="ae-lab">
    <div class="ae-head">
      <div>
        <span class="ae-badge">INTERACTIVE LAB · 第5章</span>
        <h4 class="ae-title">负反馈四种组态变换与深度负反馈估算实验室</h4>
      </div>
      <span class="ae-regime" :class="calc.isDeep ? 'is-ok' : 'is-warn'">
        {{ calc.isDeep ? `深度负反馈 1+AF = ${calc.depth.toFixed(1)}` : `浅负反馈 1+AF = ${calc.depth.toFixed(1)}` }}
      </span>
    </div>

    <div class="ae-presets">
      <button
        v-for="item in Object.values(topoMap)"
        :key="item.id"
        type="button"
        class="ae-chip"
        :class="{ 'is-active': topo === item.id }"
        @click="topo = item.id"
      >
        {{ item.name }}
      </button>
    </div>

    <div class="ae-controls">
      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>开环放大倍数 A</span>
          <strong>{{ openGain }}</strong>
        </span>
        <input v-model.number="openGain" type="range" min="20" max="5000" step="20" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>反馈系数 F</span>
          <strong>{{ fbFactor.toFixed(3) }}</strong>
        </span>
        <input v-model.number="fbFactor" type="range" min="0.005" max="0.25" step="0.005" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>开环输入电阻 R<sub>i</sub></span>
          <strong>{{ riK }} kΩ</strong>
        </span>
        <input v-model.number="riK" type="range" min="1" max="100" step="1" />
      </label>

      <label class="ae-slider">
        <span class="ae-slider-row">
          <span>开环输出电阻 R<sub>o</sub></span>
          <strong>{{ roK.toFixed(1) }} kΩ</strong>
        </span>
        <input v-model.number="roK" type="range" min="0.1" max="10" step="0.1" />
      </label>
    </div>

    <div class="ae-panel">
      <div class="ae-panel-label">
        {{ meta.name }}（{{ meta.idealModel }}）—— 开环（浅灰）vs. 闭环（主色）对数尺度变换
      </div>
      <svg :viewBox="`0 0 ${W} ${H}`" class="ae-svg" role="img" aria-label="负反馈性能变换对比图">
        <g v-for="(b, idx) in bars" :key="b.label" :transform="`translate(0, ${14 + idx * 52})`">
          <text x="8" y="13" class="svg-row-title">{{ b.label }}（{{ b.trend }}）</text>
          <!-- Open bar -->
          <rect x="165" y="2" :width="b.wOpen" height="12" rx="2" class="svg-bar-open" />
          <text :x="171 + b.wOpen" y="12" class="svg-bar-txt-muted">{{ b.openStr }}</text>
          <!-- Closed bar -->
          <rect x="165" y="19" :width="b.wClosed" height="14" rx="2" class="svg-bar-closed" />
          <text :x="171 + b.wClosed" y="30" class="svg-bar-txt">{{ b.closedStr }}</text>
        </g>
      </svg>

      <p class="ae-note">
        <strong>{{ meta.stabilizes }}：</strong>{{ meta.desc }}
        当开环增益 A 因温度或更换管子漂移 <code>±20%</code> 时，引入负反馈后闭环增益相对漂移仅剩
        <strong>±{{ calc.driftPct.toFixed(2) }}%</strong>！
      </p>
    </div>

    <div class="ae-metrics">
      <div class="ae-metric">
        <span>精确闭环增益 A<sub>f</sub> = A/(1+AF)</span>
        <strong>{{ calc.afExact.toFixed(2) }}</strong>
      </div>
      <div class="ae-metric">
        <span>深度负反馈估算 1/F</span>
        <strong>{{ calc.afDeep.toFixed(2) }}（误差 {{ calc.relErrPct.toFixed(2) }}%）</strong>
      </div>
      <div class="ae-metric">
        <span>闭环输入 / 输出电阻</span>
        <strong>{{ fmtRes(calc.riF) }} / {{ fmtRes(calc.roF) }}</strong>
      </div>
      <div class="ae-metric">
        <span>闭环展宽后上限频率 f<sub>Hf</sub></span>
        <strong>{{ fmtFreqK(calc.fhF) }}</strong>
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

  &.is-active,
  &:hover {
    border-color: var(--vp-c-accent);
    background: var(--vp-c-accent-soft);
    color: var(--vp-c-accent);
    font-weight: 600;
  }
}

.ae-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem 1.1rem;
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

.svg-row-title { fill: var(--ink); font-size: 11px; font-weight: 600; }
.svg-bar-open { fill: var(--vp-c-text-mute); opacity: 0.35; }
.svg-bar-closed { fill: var(--vp-c-accent); opacity: 0.88; }
.svg-bar-txt-muted { fill: var(--vp-c-text-mute); font-family: var(--vp-font-mono); font-size: 9.5px; }
.svg-bar-txt { fill: var(--vp-c-accent); font-family: var(--vp-font-mono); font-size: 10px; font-weight: 700; }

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
