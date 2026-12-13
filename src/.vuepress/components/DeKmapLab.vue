<script setup lang="ts">
import { computed, ref } from "vue";

type CellVal = 0 | 1 | 2; // 0 = 0, 1 = 1, 2 = × (don't care)

const GRAY = [0, 1, 3, 2] as const;
const GRAY_LABELS = ["00", "01", "11", "10"] as const;
const VARS = ["A", "B", "C", "D"] as const;
const LOOP_COLORS = ["#2563eb", "#1e7a56", "#c27803", "#c83e37", "#7c3aed", "#0891b2"];

const cells = ref<CellVal[]>(Array(16).fill(0) as CellVal[]);
const fixHazards = ref(false);
const activePreset = ref("无关项化简（BCD > 5）");

interface Preset {
  label: string;
  ones: number[];
  dcs: number[];
  fixHazards?: boolean;
}

const presets: Preset[] = [
  { label: "无关项化简（BCD > 5）", ones: [6, 7, 8, 9], dcs: [10, 11, 12, 13, 14, 15] },
  { label: "静态 1 冒险（AB' + BC）", ones: [6, 7, 8, 9, 10, 11, 14, 15], dcs: [], fixHazards: false },
  { label: "四角环绕圈（B'D'）", ones: [0, 2, 8, 10], dcs: [] },
  { label: "交通灯故障监视（Ch4）", ones: [0, 3, 5, 6, 7, 8, 11, 13, 14, 15], dcs: [] },
  { label: "四变量混合（含 ×）", ones: [0, 1, 4, 5, 10, 11, 14, 15], dcs: [2, 6] },
  { label: "清空归零", ones: [], dcs: [] },
];

const applyPreset = (p: Preset): void => {
  const next = Array(16).fill(0) as CellVal[];
  for (const m of p.ones) next[m] = 1;
  for (const d of p.dcs) next[d] = 2;
  cells.value = next;
  activePreset.value = p.label;
  if (typeof p.fixHazards === "boolean") fixHazards.value = p.fixHazards;
};

// Initialize with first preset
applyPreset(presets[0]);

const mintermAt = (r: number, c: number): number => (GRAY[r] << 2) | GRAY[c];

const toggleCell = (r: number, c: number): void => {
  const m = mintermAt(r, c);
  const next = [...cells.value];
  next[m] = ((next[m] + 1) % 3) as CellVal;
  cells.value = next;
  activePreset.value = "自定义";
};

const popcount = (n: number): number => {
  let x = n;
  let k = 0;
  while (x) {
    x &= x - 1;
    k++;
  }
  return k;
};

interface Cube {
  mask: number; // bit k = 1 means variable k is fixed
  val: number;  // fixed bit values
  literals: number;
  term: string;
  covers: number[];
  isConsensus?: boolean;
}

const cubeToTerm = (mask: number, val: number): string => {
  if (mask === 0) return "1";
  let out = "";
  for (let i = 0; i < 4; i++) {
    const bit = 1 << (3 - i);
    if (mask & bit) {
      out += val & bit ? VARS[i] : `${VARS[i]}'`;
    }
  }
  return out;
};

const cubeCovers = (mask: number, val: number): number[] => {
  const res: number[] = [];
  for (let m = 0; m < 16; m++) {
    if ((m & mask) === val) res.push(m);
  }
  return res;
};

const solution = computed(() => {
  const grid = cells.value;
  const ones: number[] = [];
  const dcs: number[] = [];
  for (let m = 0; m < 16; m++) {
    if (grid[m] === 1) ones.push(m);
    else if (grid[m] === 2) dcs.push(m);
  }

  if (ones.length === 0) {
    return {
      ones,
      dcs,
      baseCover: [] as Cube[],
      finalCover: [] as Cube[],
      hazards: [] as { m1: number; m2: number; bridge: Cube }[],
      expr: "0",
      literals: 0,
      constVal: 0 as 0 | 1 | null,
    };
  }

  // Enumerate all 81 valid cubes (for each of 4 vars: 0, 1, or don't-care)
  const validCubes: Cube[] = [];
  for (let mask = 0; mask < 16; mask++) {
    for (let val = 0; val < 16; val++) {
      if ((val & ~mask) !== 0) continue;
      const cov = cubeCovers(mask, val);
      let ok = true;
      let hitsOne = false;
      for (const m of cov) {
        if (grid[m] === 0) {
          ok = false;
          break;
        }
        if (grid[m] === 1) hitsOne = true;
      }
      if (ok && hitsOne) {
        validCubes.push({
          mask,
          val,
          literals: popcount(mask),
          term: cubeToTerm(mask, val),
          covers: cov,
        });
      }
    }
  }

  // Check tautology (all cells 1 or ×)
  const fullCube = validCubes.find((c) => c.mask === 0);
  if (fullCube) {
    return {
      ones,
      dcs,
      baseCover: [fullCube],
      finalCover: [fullCube],
      hazards: [] as { m1: number; m2: number; bridge: Cube }[],
      expr: "1",
      literals: 0,
      constVal: 1 as 0 | 1 | null,
    };
  }

  // Keep only Prime Implicants (not strictly contained in a larger valid cube)
  const primes = validCubes.filter(
    (c) =>
      !validCubes.some(
        (o) => o !== c && (o.mask & c.mask) === o.mask && (c.val & o.mask) === o.val && o.literals < c.literals
      )
  );

  // Bitmask over `ones` indices
  const oneIdx = new Map<number, number>();
  ones.forEach((m, idx) => oneIdx.set(m, idx));
  const fullMask = (1 << ones.length) - 1;
  const piBitmask = primes.map((p) => {
    let bm = 0;
    for (const m of p.covers) {
      const idx = oneIdx.get(m);
      if (idx !== undefined) bm |= 1 << idx;
    }
    return bm;
  });

  // Extract essential prime implicants
  const essential: number[] = [];
  let covered = 0;
  for (let i = 0; i < ones.length; i++) {
    const bit = 1 << i;
    let owner = -1;
    let count = 0;
    for (let j = 0; j < primes.length; j++) {
      if (piBitmask[j] & bit) {
        owner = j;
        count++;
      }
    }
    if (count === 1 && !essential.includes(owner)) {
      essential.push(owner);
      covered |= piBitmask[owner];
    }
  }

  // Exact branch-and-bound for remaining uncovered minterms
  const remainingPIs = primes
    .map((_, idx) => idx)
    .filter((idx) => !essential.includes(idx) && (piBitmask[idx] & ~covered) !== 0);

  let bestExtra: number[] | null = null;
  let bestCount = Infinity;
  let bestLits = Infinity;

  const search = (covMask: number, chosen: number[], lits: number): void => {
    if (chosen.length > bestCount) return;
    if (chosen.length === bestCount && lits >= bestLits) return;
    if (covMask === fullMask) {
      bestExtra = [...chosen];
      bestCount = chosen.length;
      bestLits = lits;
      return;
    }
    // Pick uncovered minterm with fewest covering remaining PIs (MRV heuristic)
    let pickBit = -1;
    let minOpts = Infinity;
    let bestCands: number[] = [];
    for (let i = 0; i < ones.length; i++) {
      const bit = 1 << i;
      if (covMask & bit) continue;
      const cands = remainingPIs.filter((idx) => (piBitmask[idx] & bit) !== 0);
      if (cands.length < minOpts) {
        minOpts = cands.length;
        pickBit = bit;
        bestCands = cands;
      }
    }
    if (pickBit === -1) return;
    // Order candidates by largest new coverage, then fewest literals
    bestCands.sort((a, b) => {
      const ga = popcount(piBitmask[a] & ~covMask);
      const gb = popcount(piBitmask[b] & ~covMask);
      if (gb !== ga) return gb - ga;
      return primes[a].literals - primes[b].literals;
    });
    for (const cand of bestCands) {
      chosen.push(cand);
      search(covMask | piBitmask[cand], chosen, lits + primes[cand].literals);
      chosen.pop();
    }
  };

  search(covered, [], 0);
  const chosenIdxs = [...essential, ...(bestExtra ?? [])];
  const baseCover = chosenIdxs
    .map((idx) => primes[idx])
    .sort((a, b) => a.literals - b.literals || a.term.localeCompare(b.term));

  // Detect Static-1 Hazards: adjacent 1-minterms not jointly covered by any single implicant in baseCover
  const hazards: { m1: number; m2: number; bridge: Cube }[] = [];
  for (let i = 0; i < ones.length; i++) {
    for (let j = i + 1; j < ones.length; j++) {
      const m1 = ones[i];
      const m2 = ones[j];
      if (popcount(m1 ^ m2) !== 1) continue;
      const jointlyCovered = baseCover.some((c) => (m1 & c.mask) === c.val && (m2 & c.mask) === c.val);
      if (!jointlyCovered) {
        // Find largest prime implicant covering both m1 and m2
        const bridge =
          primes
            .filter((p) => (m1 & p.mask) === p.val && (m2 & p.mask) === p.val)
            .sort((a, b) => a.literals - b.literals)[0] ?? {
            mask: 15 ^ (m1 ^ m2),
            val: m1 & ~(m1 ^ m2),
            literals: 3,
            term: cubeToTerm(15 ^ (m1 ^ m2), m1 & ~(m1 ^ m2)),
            covers: [m1, m2],
          };
        hazards.push({ m1, m2, bridge });
      }
    }
  }

  // Build final cover (optionally adding unique consensus bridge cubes)
  const finalCover: Cube[] = [...baseCover];
  if (fixHazards.value && hazards.length > 0) {
    for (const h of hazards) {
      const already = finalCover.some((c) => (h.m1 & c.mask) === c.val && (h.m2 & c.mask) === c.val);
      if (!already) {
        finalCover.push({ ...h.bridge, isConsensus: true });
      }
    }
  }

  const expr = finalCover.map((c) => c.term).join(" + ");
  const literals = finalCover.reduce((acc, c) => acc + c.literals, 0);

  return {
    ones,
    dcs,
    baseCover,
    finalCover,
    hazards,
    expr,
    literals,
    constVal: null as 0 | 1 | null,
  };
});

// Compute SVG loop overlay shapes on 4x4 grid (cell size = 64px, origin = (56, 48))
const CELL = 64;
const OX = 56;
const OY = 48;
const SVG_W = OX + 4 * CELL + 18;
const SVG_H = OY + 4 * CELL + 18;

interface LoopPath {
  d: string;
  color: string;
  dashed: boolean;
  term: string;
}

const getRuns = (indices: number[]): { start: number; len: number; openStart: boolean; openEnd: boolean }[] => {
  if (indices.length === 4) return [{ start: 0, len: 4, openStart: false, openEnd: false }];
  if (indices.length === 2 && indices[0] === 0 && indices[1] === 3) {
    return [
      { start: 0, len: 1, openStart: true, openEnd: false },
      { start: 3, len: 1, openStart: false, openEnd: true },
    ];
  }
  return [{ start: indices[0], len: indices.length, openStart: false, openEnd: false }];
};

// Build rounded-rect path that can leave specified edges open (for torus wrap-around)
const boxPath = (
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  openL: boolean,
  openR: boolean,
  openT: boolean,
  openB: boolean
): string => {
  const rad = Math.min(r, w / 2, h / 2);
  if (!openL && !openR && !openT && !openB) {
    return `M${x + rad},${y} H${x + w - rad} A${rad},${rad} 0 0 1 ${x + w},${y + rad} V${y + h - rad} A${rad},${rad} 0 0 1 ${x + w - rad},${y + h} H${x + rad} A${rad},${rad} 0 0 1 ${x},${y + h - rad} V${y + rad} A${rad},${rad} 0 0 1 ${x + rad},${y} Z`;
  }
  const segs: string[] = [];
  // Draw each closed side with smooth corner arcs where adjacent sides are closed
  if (!openT) {
    const x1 = openL ? x : x + rad;
    const x2 = openR ? x + w : x + w - rad;
    segs.push(`M${x1},${y} H${x2}`);
  }
  if (!openT && !openR) segs.push(`M${x + w - rad},${y} A${rad},${rad} 0 0 1 ${x + w},${y + rad}`);
  if (!openR) {
    const y1 = openT ? y : y + rad;
    const y2 = openB ? y + h : y + h - rad;
    segs.push(`M${x + w},${y1} V${y2}`);
  }
  if (!openR && !openB) segs.push(`M${x + w},${y + h - rad} A${rad},${rad} 0 0 1 ${x + w - rad},${y + h}`);
  if (!openB) {
    const x1 = openR ? x + w : x + w - rad;
    const x2 = openL ? x : x + rad;
    segs.push(`M${x1},${y + h} H${x2}`);
  }
  if (!openB && !openL) segs.push(`M${x + rad},${y + h} A${rad},${rad} 0 0 1 ${x},${y + h - rad}`);
  if (!openL) {
    const y1 = openB ? y + h : y + h - rad;
    const y2 = openT ? y : y + rad;
    segs.push(`M${x},${y1} V${y2}`);
  }
  if (!openL && !openT) segs.push(`M${x},${y + rad} A${rad},${rad} 0 0 1 ${x + rad},${y}`);
  return segs.join(" ");
};

const loopOverlays = computed<LoopPath[]>(() => {
  const cov = solution.value.finalCover;
  if (cov.length === 0) return [];
  const res: LoopPath[] = [];
  cov.forEach((cube, idx) => {
    const color = cube.isConsensus ? "#1e7a56" : LOOP_COLORS[idx % LOOP_COLORS.length];
    const rows: number[] = [];
    const cols: number[] = [];
    const abMask = (cube.mask >> 2) & 3;
    const abVal = (cube.val >> 2) & 3;
    const cdMask = cube.mask & 3;
    const cdVal = cube.val & 3;
    for (let r = 0; r < 4; r++) {
      if ((GRAY[r] & abMask) === abVal) rows.push(r);
    }
    for (let c = 0; c < 4; c++) {
      if ((GRAY[c] & cdMask) === cdVal) cols.push(c);
    }
    const rRuns = getRuns(rows);
    const cRuns = getRuns(cols);
    const pad = 6 + (idx % 4) * 3.2;
    const paths: string[] = [];
    for (const rr of rRuns) {
      for (const cr of cRuns) {
        const x = OX + cr.start * CELL + (cr.openStart ? -3 : pad);
        const w = cr.len * CELL - (cr.openStart ? -3 : pad) - (cr.openEnd ? -3 : pad);
        const y = OY + rr.start * CELL + (rr.openStart ? -3 : pad);
        const h = rr.len * CELL - (rr.openStart ? -3 : pad) - (rr.openEnd ? -3 : pad);
        paths.push(boxPath(x, y, w, h, 10, cr.openStart, cr.openEnd, rr.openStart, rr.openEnd));
      }
    }
    res.push({
      d: paths.join(" "),
      color,
      dashed: Boolean(cube.isConsensus),
      term: cube.term,
    });
  });
  return res;
});

const cellCoord = (m: number): { r: number; c: number } => {
  const ab = (m >> 2) & 3;
  const cd = m & 3;
  return { r: GRAY.indexOf(ab as 0 | 1 | 2 | 3), c: GRAY.indexOf(cd as 0 | 1 | 2 | 3) };
};

const hazardSegments = computed(() => {
  if (fixHazards.value) return [];
  return solution.value.hazards.map((h) => {
    const p1 = cellCoord(h.m1);
    const p2 = cellCoord(h.m2);
    const wraps = Math.abs(p1.r - p2.r) > 1 || Math.abs(p1.c - p2.c) > 1;
    return {
      key: `${h.m1}-${h.m2}`,
      x1: OX + (p1.c + 0.5) * CELL,
      y1: OY + (p1.r + 0.5) * CELL,
      x2: OX + (p2.c + 0.5) * CELL,
      y2: OY + (p2.r + 0.5) * CELL,
      wraps,
      bridgeTerm: h.bridge.term,
      label: `m${h.m1}–m${h.m2}`,
    };
  });
});

const statusBadge = computed(() => {
  if (solution.value.hazards.length === 0) {
    return { text: "无静态 1 冒险", cls: "is-ok" };
  }
  if (fixHazards.value) {
    return { text: "已加冗余项消冒险", cls: "is-ok" };
  }
  return { text: `检测到 ${solution.value.hazards.length} 处静态 1 冒险`, cls: "is-bad" };
});
</script>

<template>
  <div class="de-lab">
    <div class="de-head">
      <div>
        <span class="de-badge">交互实验 · INTERACTIVE LAB</span>
        <h4 class="de-title">四变量卡诺图化简与静态 1 冒险检测实验室</h4>
      </div>
      <span class="de-status" :class="statusBadge.cls">{{ statusBadge.text }}</span>
    </div>

    <div class="de-presets">
      <button
        v-for="p in presets"
        :key="p.label"
        type="button"
        class="de-chip"
        :class="{ 'is-active': activePreset === p.label }"
        @click="applyPreset(p)"
      >
        {{ p.label }}
      </button>
    </div>

    <div class="kmap-layout">
      <!-- Interactive 4x4 K-map with SVG loop overlay -->
      <div class="de-panel kmap-board">
        <div class="de-panel-label">点击方格循环切换 0 → 1 → ×（无关项），实时自动圈选最简质蕴含项</div>
        <div class="kmap-stage">
          <svg :viewBox="`0 0 ${SVG_W} ${SVG_H}`" class="kmap-svg">
            <!-- Diagonal header AB \ CD -->
            <line :x1="10" :y1="10" :x2="OX" :y2="OY" class="svg-grid" />
            <text x="16" y="42" class="svg-var">AB</text>
            <text x="36" y="24" class="svg-var">CD</text>

            <!-- Col headers -->
            <text
              v-for="(lbl, c) in GRAY_LABELS"
              :key="'ch' + c"
              :x="OX + (c + 0.5) * CELL"
              y="32"
              class="svg-gray"
              text-anchor="middle"
            >
              {{ lbl }}
            </text>
            <!-- Row headers -->
            <text
              v-for="(lbl, r) in GRAY_LABELS"
              :key="'rh' + r"
              x="30"
              :y="OY + (r + 0.5) * CELL + 5"
              class="svg-gray"
              text-anchor="middle"
            >
              {{ lbl }}
            </text>

            <!-- Grid cells (clickable) -->
            <template v-for="r in 4" :key="'row' + r">
              <g
                v-for="c in 4"
                :key="'cell' + r + '-' + c"
                class="svg-cell-grp"
                role="button"
                tabindex="0"
                @click="toggleCell(r - 1, c - 1)"
                @keydown.enter.prevent="toggleCell(r - 1, c - 1)"
                @keydown.space.prevent="toggleCell(r - 1, c - 1)"
              >
                <rect
                  :x="OX + (c - 1) * CELL"
                  :y="OY + (r - 1) * CELL"
                  :width="CELL"
                  :height="CELL"
                  class="svg-cell"
                  :class="{
                    'is-one': cells[mintermAt(r - 1, c - 1)] === 1,
                    'is-dc': cells[mintermAt(r - 1, c - 1)] === 2,
                  }"
                />
                <text
                  :x="OX + (c - 1) * CELL + 6"
                  :y="OY + (r - 1) * CELL + 14"
                  class="svg-minterm"
                >
                  m{{ mintermAt(r - 1, c - 1) }}
                </text>
                <text
                  :x="OX + (c - 0.5) * CELL"
                  :y="OY + (r - 0.5) * CELL + 8"
                  class="svg-val"
                  :class="{
                    'is-one': cells[mintermAt(r - 1, c - 1)] === 1,
                    'is-dc': cells[mintermAt(r - 1, c - 1)] === 2,
                  }"
                  text-anchor="middle"
                >
                  {{ cells[mintermAt(r - 1, c - 1)] === 2 ? "×" : cells[mintermAt(r - 1, c - 1)] }}
                </text>
              </g>
            </template>

            <!-- Hazard warning connectors (non-wrapping adjacent pairs) -->
            <g pointer-events="none">
              <template v-for="hz in hazardSegments" :key="hz.key">
                <line
                  v-if="!hz.wraps"
                  :x1="hz.x1"
                  :y1="hz.y1"
                  :x2="hz.x2"
                  :y2="hz.y2"
                  class="svg-hazard-line"
                />
                <circle :cx="hz.x1" :cy="hz.y1" r="4" class="svg-hazard-dot" />
                <circle :cx="hz.x2" :cy="hz.y2" r="4" class="svg-hazard-dot" />
              </template>
            </g>

            <!-- Prime implicant loops -->
            <g pointer-events="none">
              <path
                v-for="(lp, idx) in loopOverlays"
                :key="'lp' + idx"
                :d="lp.d"
                fill="none"
                :stroke="lp.color"
                stroke-width="2.6"
                stroke-linecap="round"
                :stroke-dasharray="lp.dashed ? '6 4' : undefined"
              />
            </g>
          </svg>
        </div>
      </div>

      <!-- Result & Hazard Analysis panel -->
      <div class="de-panel kmap-info">
        <div class="de-panel-label">最简与或表达式（SOP）与蕴含项分解</div>
        <div class="expr-box">
          <span class="expr-lhs">Y =</span>
          <span class="expr-rhs">{{ solution.expr }}</span>
        </div>

        <div class="term-list">
          <span v-if="solution.finalCover.length === 0" class="term-empty">
            恒为 0（请点击左侧方格置 1 或选择示例）
          </span>
          <span
            v-for="(cube, idx) in solution.finalCover"
            :key="cube.term + idx"
            class="term-pill"
            :style="{
              borderColor: cube.isConsensus ? '#1e7a56' : LOOP_COLORS[idx % LOOP_COLORS.length],
              color: cube.isConsensus ? '#1e7a56' : LOOP_COLORS[idx % LOOP_COLORS.length],
            }"
          >
            {{ cube.term }}
            <small>{{ cube.isConsensus ? "冗余消险项" : `${cube.covers.length}格圈` }}</small>
          </span>
        </div>

        <div class="minterm-summary">
          <div>
            <span class="ms-k">Σm：</span>
            <code>{{ solution.ones.length ? `Σm(${solution.ones.join(", ")})` : "∅" }}</code>
          </div>
          <div v-if="solution.dcs.length">
            <span class="ms-k">Σd：</span>
            <code>{{ `Σd(${solution.dcs.join(", ")})` }}</code>
          </div>
        </div>

        <div class="hazard-box" :class="{ 'is-warn': solution.hazards.length > 0 && !fixHazards }">
          <label class="de-check">
            <input v-model="fixHazards" type="checkbox" />
            <span>自动添加共识冗余项以消除静态 1 冒险（Ch4）</span>
          </label>
          <p v-if="solution.hazards.length === 0" class="hazard-note">
            任意相邻两个 1 格均落在同一卡诺圈内，单变量翻转时不会产生负尖峰毛刺。
          </p>
          <p v-else-if="!fixHazards" class="hazard-note">
            存在 <strong>{{ solution.hazards.length }}</strong> 对未共圈的相邻 1 格（
            <code>{{ solution.hazards.map((h) => `m${h.m1}–m${h.m2}`).join("、") }}</code>
            ），对应变量翻转瞬间可能产生 <code>1→0→1</code> 静态 1 冒险！勾选上方可补入冗余项
            <code>{{ [...new Set(solution.hazards.map((h) => h.bridge.term))].join(" + ") }}</code>。
          </p>
          <p v-else class="hazard-note">
            已用虚线绿色圈补入冗余桥接项，跨圈过渡期间输出保持恒定 1，静态 1 冒险已消除。
          </p>
        </div>
      </div>
    </div>

    <div class="de-metrics">
      <div class="de-metric">
        <span>乘积项数（圈数）</span>
        <strong>{{ solution.constVal !== null ? 0 : solution.finalCover.length }}</strong>
      </div>
      <div class="de-metric">
        <span>字面量总数（门输入代价）</span>
        <strong>{{ solution.literals }}</strong>
      </div>
      <div class="de-metric">
        <span>有效最小项 / 无关项</span>
        <strong>{{ solution.ones.length }} / {{ solution.dcs.length }}</strong>
      </div>
      <div class="de-metric">
        <span>静态 1 冒险对数</span>
        <strong>{{ fixHazards ? 0 : solution.hazards.length }}</strong>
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
  margin-bottom: 0.85rem;
}

.de-chip {
  padding: 0.24rem 0.58rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
  color: var(--vp-c-text);
  font-size: 0.79rem;
  cursor: pointer;
  transition: border-color 0.16s, color 0.16s, background-color 0.16s;

  &.is-active,
  &:hover {
    border-color: var(--vp-c-accent);
    background: var(--vp-c-accent-soft);
    color: var(--vp-c-accent);
    font-weight: 600;
  }
}

.kmap-layout {
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  gap: 0.85rem;
  margin-bottom: 0.85rem;
}

.de-panel {
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--vp-c-border);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg);
}

.de-panel-label {
  margin-bottom: 0.45rem;
  color: var(--vp-c-text-mute);
  font-size: 0.77rem;
  font-weight: 600;
}

.kmap-stage {
  display: flex;
  justify-content: center;
}

.kmap-svg {
  display: block;
  width: 100%;
  max-width: 330px;
  height: auto;
  user-select: none;
}

.svg-grid {
  stroke: var(--vp-c-text-mute);
  stroke-width: 1.2;
}

.svg-var {
  fill: var(--ink);
  font-family: var(--vp-font-mono);
  font-size: 11px;
  font-weight: 700;
}

.svg-gray {
  fill: var(--vp-c-accent);
  font-family: var(--vp-font-mono);
  font-size: 12px;
  font-weight: 600;
}

.svg-cell-grp {
  cursor: pointer;

  &:hover .svg-cell {
    fill: var(--vp-c-accent-soft);
  }
}

.svg-cell {
  fill: var(--vp-c-bg);
  stroke: var(--vp-c-border);
  stroke-width: 1.3;
  transition: fill 0.14s;

  &.is-one {
    fill: rgb(37 99 235 / 8%);
  }

  &.is-dc {
    fill: rgb(194 120 3 / 9%);
  }
}

.svg-minterm {
  fill: var(--vp-c-text-mute);
  font-family: var(--vp-font-mono);
  font-size: 9.5px;
}

.svg-val {
  fill: var(--vp-c-text-mute);
  font-family: var(--vp-font-mono);
  font-size: 21px;
  font-weight: 700;

  &.is-one {
    fill: var(--ink);
  }

  &.is-dc {
    fill: #c27803;
  }
}

.svg-hazard-line {
  stroke: #c83e37;
  stroke-width: 2.2;
  stroke-dasharray: 3 3;
}

.svg-hazard-dot {
  fill: #c83e37;
}

.kmap-info {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.expr-box {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: baseline;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);
  font-family: var(--vp-font-mono);
}

.expr-lhs {
  color: var(--vp-c-text-mute);
  font-size: 0.9rem;
  font-weight: 600;
}

.expr-rhs {
  color: var(--ink);
  font-size: 1.02rem;
  font-weight: 700;
  word-break: break-word;
}

.term-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.term-empty {
  color: var(--vp-c-text-mute);
  font-size: 0.82rem;
}

.term-pill {
  display: inline-flex;
  gap: 0.35rem;
  align-items: center;
  padding: 0.18rem 0.52rem;
  border: 1.5px solid;
  border-radius: var(--r, 2px);
  font-family: var(--vp-font-mono);
  font-size: 0.82rem;
  font-weight: 700;

  small {
    opacity: 0.85;
    font-family: inherit;
    font-size: 0.7rem;
    font-weight: 500;
  }
}

.minterm-summary {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.8rem;

  .ms-k {
    color: var(--vp-c-text-mute);
    font-weight: 600;
  }

  code {
    font-family: var(--vp-font-mono);
    font-size: 0.78rem;
  }
}

.hazard-box {
  margin-top: auto;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--r, 2px);
  background: var(--vp-c-bg-alt);

  &.is-warn {
    border-color: rgb(200 62 55 / 45%);
    background: rgb(200 62 55 / 6%);
  }
}

.de-check {
  display: inline-flex;
  gap: 0.45rem;
  align-items: center;
  color: var(--ink);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;

  input {
    accent-color: var(--vp-c-accent);
  }
}

.hazard-note {
  margin: 0.38rem 0 0 !important;
  color: var(--vp-c-text-mute);
  font-size: 0.78rem;
  line-height: 1.5;
  text-align: left !important;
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
    font-size: 0.72rem;
  }

  strong {
    display: block;
    margin-top: 0.14rem;
    color: var(--ink);
    font-family: var(--vp-font-mono);
    font-size: 0.84rem;
    font-variant-numeric: tabular-nums;
  }
}

@media (max-width: 719px) {
  .kmap-layout {
    grid-template-columns: 1fr;
  }

  .de-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
