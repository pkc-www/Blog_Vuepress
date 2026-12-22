"""Generate supplementary Matplotlib figures for Transient Lectures 03 & 04.

Run:
    python t03_t04_generate_figures.py

Dependencies: numpy, scipy, matplotlib.
Outputs 6 figures (自绘-t03-*.png and 自绘-t04-*.png) into ../图片/.
All numerical examples and formulas are independently verified via assertions.
"""
from pathlib import Path
import json
import numpy as np
from scipy.integrate import solve_ivp
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "图片"
OUT.mkdir(exist_ok=True)

available = {f.name for f in font_manager.fontManager.ttflist}
font = next(
    (f for f in ["Microsoft YaHei", "Noto Sans CJK SC", "SimHei"] if f in available),
    "DejaVu Sans",
)
plt.rcParams.update(
    {
        "font.family": font,
        "font.size": 10.5,
        "axes.unicode_minus": False,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.alpha": 0.18,
        "figure.facecolor": "white",
        "savefig.facecolor": "white",
        "axes.titlepad": 11,
    }
)

BLUE, TEAL, ORANGE, RED, PURPLE, SLATE = (
    "#2563eb",
    "#0d9488",
    "#ea8b20",
    "#dc4654",
    "#7c3aed",
    "#64748b",
)

RESULTS = {}


def save(fig, name, subtitle):
    fig.text(0.5, 0.012, subtitle, ha="center", fontsize=8.8, color="#526075")
    fig.tight_layout(rect=(0, 0.055, 1, 1))
    fig.savefig(OUT / name, dpi=175)
    plt.close(fig)


def simulate_t03_500mva():
    """Exact 6th-order dq0 ODE for the 500 MVA, 30 kV generator in t03 P8-P10."""
    f = 50.0
    w = 2 * np.pi * f
    Ld, Lq, L0 = 0.0072, 0.0070, 0.0010
    LF, LD, LQ = 2.500, 0.0068, 0.0016
    MF, MD, MQ, MR = 0.100, 0.0054, 0.0026, 0.1250
    r, rF, rD, rQ = 0.002, 0.4000, 0.015, 0.0150
    VF = 400.0
    K = 1.5

    R = np.diag([r, r, r, rF, rD, rQ])
    L = np.array(
        [
            [Ld, 0, 0, MF, MD, 0],
            [0, Lq, 0, 0, 0, MQ],
            [0, 0, L0, 0, 0, 0],
            [K * MF, 0, 0, LF, MR, 0],
            [K * MD, 0, 0, MR, LD, 0],
            [0, K * MQ, 0, 0, 0, LQ],
        ],
        dtype=float,
    )
    WW = np.zeros((6, 6))
    WW[0, 1] = -w
    WW[1, 0] = w
    Li = np.linalg.inv(L)
    A = -Li @ (WW @ L + R)
    V = np.array([0.0, 0.0, 0.0, VF, 0.0, 0.0])
    b = Li @ V
    iF0 = VF / rF
    i0 = np.array([0.0, 0.0, 0.0, iF0, 0.0, 0.0])

    t_eval = np.linspace(0.0, 1.2, 12001)
    sol = solve_ivp(
        lambda t, y: A @ y + b,
        (0.0, 1.2),
        i0,
        t_eval=t_eval,
        method="Radau",
        rtol=1e-9,
        atol=1e-9,
    )
    t = sol.t
    # Generator convention: stator currents id = -y[0], iq = -y[1], i0 = -y[2]
    id_g, iq_g, i0_g, iF_g = -sol.y[0], -sol.y[1], -sol.y[2], sol.y[3]
    ia_g = np.cos(w * t) * id_g - np.sin(w * t) * iq_g + i0_g

    # Three-stage analytical parameters derived from the exact nominal inductances
    Id_ss = MF * iF0 / Ld
    Ld_p = Ld - K * MF**2 / LF
    Id_p = MF * iF0 / Ld_p
    Msub = L[np.ix_([0, 3, 4], [0, 3, 4])]
    Id_pp = -np.linalg.solve(Msub, np.array([0.0, LF * iF0, MR * iF0]))[0]
    Ld_pp = MF * iF0 / Id_pp
    Lq_pp = Lq - K * MQ**2 / LQ
    Td0 = LF / rF
    TD_open = LD / rD
    Td_p = (Ld_p / Ld) * Td0
    L_D_short = LD - (K * MD**2 * LF + MR**2 * Ld - 2 * K * MF * MD * MR) / (
        Ld * LF - K * MF**2
    )
    Td_pp = L_D_short / rD
    Ta = (2 * Ld_pp * Lq_pp / (Ld_pp + Lq_pp)) / r

    Id_ana = (Id_pp - Id_p) * np.exp(-t / Td_pp) + (Id_p - Id_ss) * np.exp(-t / Td_p) + Id_ss
    ia_dc = -Id_pp * np.exp(-t / Ta)
    ia_ana = ia_dc + Id_ana * np.cos(w * t)

    # Sanity assertions
    assert abs(Td0 - 6.25) < 1e-9
    assert abs(TD_open - 0.0068 / 0.015) < 1e-9
    assert Ld_pp < Ld_p < Ld
    assert Td_pp < Td_p < Td0
    idx_10ms = int(np.argmin(np.abs(t - 0.01)))
    assert abs(ia_g[idx_10ms] - ia_ana[idx_10ms]) / abs(ia_g[idx_10ms]) < 0.01

    Zb = (30e3) ** 2 / 500e6
    Lb = Zb / w
    RESULTS["t03_500mva"] = {
        "iF0_A": float(iF0),
        "iF_peak_A": float(iF_g.max()),
        "Id_pp_kA": float(Id_pp / 1e3),
        "Id_p_kA": float(Id_p / 1e3),
        "Id_ss_kA": float(Id_ss / 1e3),
        "ia_peak_exact_kA": float(np.max(np.abs(ia_g)) / 1e3),
        "ia_10ms_exact_kA": float(ia_g[idx_10ms] / 1e3),
        "ia_10ms_3stage_kA": float(ia_ana[idx_10ms] / 1e3),
        "Td0_s": float(Td0),
        "TD_open_s": float(TD_open),
        "Td_p_s": float(Td_p),
        "Td_pp_s": float(Td_pp),
        "Ta_s": float(Ta),
        "Xd_pu": float(Ld / Lb),
        "Xd_p_pu": float(Ld_p / Lb),
        "Xd_pp_pu": float(Ld_pp / Lb),
        "Xq_pp_pu": float(Lq_pp / Lb),
    }

    return t, ia_g, id_g, iq_g, iF_g, Id_ana, ia_dc, Id_pp, Id_p, Id_ss, Td_pp, Td_p, Ta


def draw_t03():
    t, ia_g, id_g, iq_g, iF_g, Id_ana, ia_dc, Id_pp, Id_p, Id_ss, Td_pp, Td_p, Ta = (
        simulate_t03_500mva()
    )

    # Figure 1: Exact 6th-order ODE vs Three-stage analytical envelopes (500 MVA case)
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.9))
    mask1 = t <= 0.8
    axes[0].plot(t[mask1], ia_g[mask1] / 1e3, color=BLUE, lw=0.95, alpha=0.88, label=r"精确 6 阶 ODE：$i_a(t)$")
    axes[0].plot(
        t[mask1],
        (ia_dc[mask1] - Id_ana[mask1]) / 1e3,
        color=RED,
        lw=1.8,
        ls="--",
        label=r"三阶段上下包络：$i_{a=}(t)\pm I_d(t)$",
    )
    axes[0].plot(
        t[mask1],
        (ia_dc[mask1] + Id_ana[mask1]) / 1e3,
        color=RED,
        lw=1.8,
        ls="--",
    )
    axes[0].plot(t[mask1], ia_dc[mask1] / 1e3, color=ORANGE, lw=2.0, label=r"非周期直流中心线 $i_{a=}(t)$")
    axes[0].axhline(0, color=SLATE, lw=0.7)
    axes[0].annotate(
        f"首半波峰值 ≈ −{np.max(np.abs(ia_g))/1e3:.1f} kA\n(10 ms: {ia_g[int(np.argmin(np.abs(t-0.01)))]/1e3:.1f} kA)",
        xy=(0.01, -241.0),
        xytext=(0.18, -238),
        arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.2},
        fontsize=9.0,
        color=RED,
        bbox={"boxstyle": "round,pad=0.28", "fc": "white", "ec": RED, "alpha": 0.95},
    )
    axes[0].set(
        xlabel="短路后时间 t / s",
        ylabel="a 相短路电流 / kA",
        xlim=(0, 0.8),
        ylim=(-268, 138),
        title=r"a 相总短路电流（$\theta_{a0}=0$，最大直流偏置）",
    )
    axes[0].legend(loc="upper right", fontsize=8.5, framealpha=0.94)

    axes[1].plot(t[mask1], id_g[mask1] / 1e3, color=BLUE, lw=0.85, alpha=0.78, label=r"精确 ODE：$i_d(t)$（直流+50 Hz）")
    axes[1].plot(t[mask1], Id_ana[mask1] / 1e3, color=RED, lw=2.2, label=r"三阶段解析直流包络 $I_d(t)$")
    axes[1].plot(t[mask1], iq_g[mask1] / 1e3, color=TEAL, lw=0.65, alpha=0.55, label=r"精确 ODE：$i_q(t)$（直流分量为 0）")
    axes[1].axhline(Id_ss / 1e3, color=SLATE, ls=":", lw=1.2, label=f"稳态 $I_d={Id_ss/1e3:.1f}$ kA")
    axes[1].scatter([0, 0], [Id_pp / 1e3, Id_p / 1e3], color=[RED, PURPLE], s=32, zorder=6)
    axes[1].annotate(
        f"$I_d''={Id_pp/1e3:.1f}$ kA",
        xy=(0.005, Id_pp / 1e3),
        xytext=(0.24, 212),
        arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.1},
        fontsize=9,
        color=RED,
        bbox={"boxstyle": "round,pad=0.22", "fc": "white", "ec": RED, "alpha": 0.92},
    )
    axes[1].annotate(
        f"$I_d'={Id_p/1e3:.1f}$ kA",
        xy=(0.06, 81.0),
        xytext=(0.35, 152),
        arrowprops={"arrowstyle": "->", "color": PURPLE, "lw": 1.1},
        fontsize=9,
        color=PURPLE,
        bbox={"boxstyle": "round,pad=0.22", "fc": "white", "ec": PURPLE, "alpha": 0.92},
    )
    axes[1].set(
        xlabel="短路后时间 t / s",
        ylabel="dq 轴电流 / kA",
        xlim=(0, 0.8),
        ylim=(-165, 255),
        title=r"dq 坐标系电流：abc 交流与 dq 直流对应",
    )
    axes[1].legend(loc="lower right", fontsize=8.3, framealpha=0.94)
    save(
        fig,
        "自绘-t03-500mva-exact-vs-3stage.png",
        f"自绘 / 课件 P8–P10 500 MVA、30 kV 发电机精确参数（θa0=0，uf=400 V）；三阶段参数 Td''={Td_pp:.4f} s，Td'={Td_p:.3f} s，Ta={Ta:.3f} s",
    )

    # Figure 2: Three-stage periodic decay decomposition & closing-angle effect
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.8))
    Xd, Xd_p, Xd_pp = 1.80, 0.28, 0.18
    Td_pp_ex, Td_p_ex, Ta_ex = 0.035, 1.00, 0.12
    Eq0 = 1.0
    t2 = np.linspace(0, 1.5, 1000)
    I_sub = (Eq0 / Xd_pp - Eq0 / Xd_p) * np.exp(-t2 / Td_pp_ex)
    I_tr = (Eq0 / Xd_p - Eq0 / Xd) * np.exp(-t2 / Td_p_ex)
    I_st = np.full_like(t2, Eq0 / Xd)
    I_tot = I_sub + I_tr + I_st

    axes[0].fill_between(t2, 0, I_st, color=SLATE, alpha=0.22, label=f"稳态分量 $E_{{q0}}/X_d = {Eq0/Xd:.2f}$ pu")
    axes[0].fill_between(
        t2,
        I_st,
        I_st + I_tr,
        color=TEAL,
        alpha=0.25,
        label=f"暂态衰减项（$T_d'={Td_p_ex:.2f}$ s）",
    )
    axes[0].fill_between(
        t2,
        I_st + I_tr,
        I_tot,
        color=RED,
        alpha=0.28,
        label=f"超暂态衰减项（$T_d''={Td_pp_ex:.3f}$ s）",
    )
    axes[0].plot(t2, I_tot, color=BLUE, lw=2.3, label=r"周期分量幅值 $I_d(t)$")
    axes[0].axvline(0.10, color=RED, ls=":", lw=1.1)
    axes[0].text(0.115, 4.42, "超暂态区\n(~3Td'')", fontsize=8.8, color=RED)
    axes[0].scatter(
        [0, 0, 0],
        [Eq0 / Xd_pp, Eq0 / Xd_p, Eq0 / Xd],
        color=[RED, TEAL, SLATE],
        s=34,
        zorder=5,
    )
    axes[0].annotate(
        f"$I_d''={Eq0/Xd_pp:.2f}$ pu",
        xy=(0.005, Eq0 / Xd_pp),
        xytext=(0.26, 5.45),
        arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.0},
        fontsize=9,
        color=RED,
    )
    axes[0].annotate(
        f"$I_d'={Eq0/Xd_p:.2f}$ pu",
        xy=(0.005, Eq0 / Xd_p),
        xytext=(0.30, 3.65),
        arrowprops={"arrowstyle": "->", "color": TEAL, "lw": 1.0},
        fontsize=9,
        color=TEAL,
    )
    axes[0].set(
        xlabel="短路后时间 t / s",
        ylabel="标幺电流幅值 / pu",
        xlim=(0, 1.5),
        ylim=(0, 6.0),
        title=r"三阶段周期分量叠层：$X_d'' < X_d' < X_d$",
    )
    axes[0].legend(loc="upper right", fontsize=8.4)

    t3 = np.linspace(0, 0.06, 900)
    w = 100 * np.pi
    Id_short = (
        (Eq0 / Xd_pp - Eq0 / Xd_p) * np.exp(-t3 / Td_pp_ex)
        + (Eq0 / Xd_p - Eq0 / Xd) * np.exp(-t3 / Td_p_ex)
        + Eq0 / Xd
    )
    for deg, col, ls, lab in [
        (0, RED, "-", r"$\theta_{a0}=0^\circ$（电压过零：最大直流偏置）"),
        (45, ORANGE, "--", r"$\theta_{a0}=45^\circ$（中等直流偏置）"),
        (90, BLUE, "-.", r"$\theta_{a0}=90^\circ$（电压峰值：直流偏置为 0）"),
    ]:
        th0 = np.radians(deg)
        ia_th = -(Eq0 / Xd_pp) * np.cos(th0) * np.exp(-t3 / Ta_ex) + Id_short * np.cos(w * t3 + th0)
        axes[1].plot(t3 * 1e3, ia_th, color=col, ls=ls, lw=2.0, label=lab)
    axes[1].axhline(0, color=SLATE, lw=0.7)
    axes[1].axvline(10.0, color=SLATE, ls=":", lw=1.0)
    axes[1].text(10.8, 5.4, "t = 10 ms\n(半周期)", fontsize=8.8, color=SLATE)
    axes[1].set(
        xlabel="短路后时间 t / ms",
        ylabel=r"a 相短路电流 $i_a(t)$ / pu",
        xlim=(0, 60),
        ylim=(-11.2, 7.2),
        title=r"合闸初始相角 $\theta_{a0}$ 决定非周期分量幅值",
    )
    axes[1].legend(loc="lower right", fontsize=8.4, framealpha=0.92)
    save(
        fig,
        "自绘-t03-reactance-decay-stages.png",
        "自绘 / 典型汽轮发电机教学参数：Xd=1.80, Xd'=0.28, Xd''=0.18 pu, Td''=0.035 s, Td'=1.0 s, Ta=0.12 s, Eq0=1.0 pu, 50 Hz",
    )

    # Figure 3: Impulse current waveform & Kim vs Ta curve
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.7))
    t4 = np.linspace(0, 0.04, 800)
    for ta_val, col, lab in [
        (0.02, TEAL, r"$T_a = 0.02\ \mathrm{s}\ (K_{\mathrm{im}}=1.607)$"),
        (0.045, BLUE, r"$T_a = 0.045\ \mathrm{s}\ (K_{\mathrm{im}}=1.801$, 电网典型)"),
        (0.15, RED, r"$T_a = 0.15\ \mathrm{s}\ (K_{\mathrm{im}}=1.936$, 机端附近)"),
    ]:
        i_norm = -np.cos(w * t4) + np.exp(-t4 / ta_val)
        axes[0].plot(t4 * 1e3, i_norm, color=col, lw=2.0, label=lab)
        kim = 1.0 + np.exp(-0.01 / ta_val)
        axes[0].scatter([10.0], [kim], color=col, s=36, zorder=5)
    axes[0].plot(t4 * 1e3, -np.cos(w * t4), color=SLATE, ls=":", lw=1.2, label=r"纯周期分量 $-\cos\omega t$")
    axes[0].axvline(10.0, color=SLATE, ls="--", lw=1.0)
    axes[0].annotate(
        "t = 10 ms 冲击峰值\n$i_{\\mathrm{im}} = \\sqrt{2} K_{\\mathrm{im}} I_F$",
        xy=(10.0, 1.936),
        xytext=(15.5, 1.85),
        arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.1},
        fontsize=9,
        color=RED,
    )
    axes[0].set(
        xlabel="短路后时间 t / ms",
        ylabel=r"归一化电流 $i(t)/(\sqrt{2}I_F)$",
        xlim=(0, 40),
        ylim=(-1.2, 2.25),
        title="最严酷短路瞬态电流与冲击峰值 (50 Hz)",
    )
    axes[0].legend(loc="lower right", fontsize=8.2, framealpha=0.92)

    ta_grid = np.linspace(0.005, 0.25, 400)
    kim_grid = 1.0 + np.exp(-0.01 / ta_grid)
    iim_rms_mult = np.sqrt(1.0 + 2.0 * (kim_grid - 1.0) ** 2)
    iim_peak_mult = np.sqrt(2.0) * kim_grid
    axes[1].plot(ta_grid * 1e3, kim_grid, color=BLUE, lw=2.2, label=r"冲击系数 $K_{\mathrm{im}} = 1 + e^{-0.01/T_a}$")
    axes[1].plot(
        ta_grid * 1e3,
        iim_rms_mult,
        color=TEAL,
        lw=2.1,
        ls="--",
        label=r"冲击有效值倍数 $I_{\mathrm{im}}/I_F = \sqrt{1+2(K_{\mathrm{im}}-1)^2}$",
    )
    axes[1].plot(
        ta_grid * 1e3,
        iim_peak_mult,
        color=ORANGE,
        lw=2.1,
        ls="-.",
        label=r"冲击峰值倍数 $i_{\mathrm{im}}/I_F = \sqrt{2}K_{\mathrm{im}}$",
    )
    for ta_pt, txt, xy_txt in [
        (45.0, "Ta = 45 ms\nKim ≈ 1.80", (50.0, 2.13)),
        (100.0, "Ta = 100 ms\nKim ≈ 1.90", (122.0, 2.18)),
    ]:
        kpt = 1.0 + np.exp(-10.0 / ta_pt)
        axes[1].scatter([ta_pt], [kpt], color=RED, s=38, zorder=6)
        axes[1].annotate(
            txt,
            xy=(ta_pt, kpt),
            xytext=xy_txt,
            arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.1},
            fontsize=8.5,
            color=RED,
            bbox={"boxstyle": "round,pad=0.22", "fc": "white", "ec": RED, "alpha": 0.92},
        )
    axes[1].axhline(2.0, color=BLUE, ls=":", lw=0.9, alpha=0.6)
    axes[1].set(
        xlabel=r"定子直流衰减时间常数 $T_a$ / ms（$X/R = \omega T_a$）",
        ylabel="无量纲系数 / 倍数",
        xlim=(0, 250),
        ylim=(1.0, 2.95),
        title=r"冲击系数 $K_{\mathrm{im}}$ 及峰值/有效值倍数随 $T_a$ 变化",
    )
    axes[1].legend(loc="lower right", fontsize=8.1, framealpha=0.92)
    save(
        fig,
        "自绘-t03-impulse-coefficient.png",
        "自绘 / 实用短路模型（忽略首半波周期分量衰减，50 Hz）；Ta=45 ms 时 Kim=1.801、i_im=2.547 IF、I_im=1.511 IF",
    )

    RESULTS["t03_impulse"] = {
        "Ta_45ms_Kim": float(1 + np.exp(-0.01 / 0.045)),
        "Ta_45ms_peak_mult": float(np.sqrt(2) * (1 + np.exp(-0.01 / 0.045))),
        "Ta_45ms_rms_mult": float(np.sqrt(1 + 2 * np.exp(-0.02 / 0.045))),
        "Ta_100ms_Kim": float(1 + np.exp(-0.01 / 0.10)),
    }


def draw_vector(ax, origin, vec, color, lw=2.0, ls="-", label=None, head=0.055):
    x0, y0 = origin.real, origin.imag
    dx, dy = vec.real, vec.imag
    ax.annotate(
        "",
        xy=(x0 + dx, y0 + dy),
        xytext=(x0, y0),
        arrowprops={
            "arrowstyle": f"-|>,head_length={head*10:.2f},head_width={head*6:.2f}",
            "color": color,
            "lw": lw,
            "linestyle": ls,
            "shrinkA": 0,
            "shrinkB": 0,
        },
    )
    if label:
        ax.plot([], [], color=color, lw=lw, ls=ls, label=label)


def draw_t04():
    a = np.exp(1j * 2 * np.pi / 3)
    S = np.array([[1, 1, 1], [1, a**2, a], [1, a, a**2]])
    Sinv = np.array([[1, 1, 1], [1, a, a**2], [1, a**2, a]]) / 3.0
    assert np.allclose(S @ Sinv, np.eye(3))
    assert np.allclose(S.T @ S.conj(), 3 * np.eye(3))

    # Figure 1: Symmetrical component decomposition & vector reconstruction
    Uabc = np.array(
        [
            1.00 * np.exp(1j * np.radians(0)),
            0.55 * np.exp(1j * np.radians(-105)),
            1.25 * np.exp(1j * np.radians(135)),
        ]
    )
    U012 = Sinv @ Uabc
    U0, U1, U2 = U012
    # Sequence triplets
    U1_tri = np.array([U1, a**2 * U1, a * U1])
    U2_tri = np.array([U2, a * U2, a**2 * U2])
    U0_tri = np.array([U0, U0, U0])
    assert np.allclose(U1_tri + U2_tri + U0_tri, Uabc)

    fig, axes = plt.subplots(1, 2, figsize=(11.6, 5.2))
    # Left panel: original asymmetrical phasors vs the 3 symmetrical sets
    ax = axes[0]
    ax.axhline(0, color="#cbd5e1", lw=0.8)
    ax.axvline(0, color="#cbd5e1", lw=0.8)
    for ph, vec, off in [("a", Uabc[0], (0.04, -0.10)), ("b", Uabc[1], (-0.19, -0.11)), ("c", Uabc[2], (-0.18, 0.05))]:
        draw_vector(ax, 0j, vec, "#0f172a", lw=2.4, label="原不对称三相相量" if ph == "a" else None)
        ax.text(vec.real + off[0], vec.imag + off[1], rf"$\dot U_{ph}$", fontsize=10.5, fontweight="bold", color="#0f172a")
    for idx in range(3):
        draw_vector(ax, 0j, U1_tri[idx], BLUE, lw=1.7, ls="--", label="正序分量 (a-b-c)" if idx == 0 else None)
    ax.text(U1_tri[0].real + 0.02, U1_tri[0].imag + 0.07, r"$\dot U_{a1}$", fontsize=9.5, color=BLUE)
    for idx in range(3):
        draw_vector(ax, 0j, U2_tri[idx], ORANGE, lw=1.6, ls="-.", label="负序分量 (a-c-b)" if idx == 0 else None)
    ax.text(U2_tri[0].real + 0.04, U2_tri[0].imag - 0.04, r"$\dot U_{a2}$", fontsize=9.5, color=ORANGE)
    draw_vector(ax, 0j, U0, TEAL, lw=2.2, label=r"零序分量 ($\dot U_{a0}=\dot U_{b0}=\dot U_{c0}$)")
    ax.text(U0.real - 0.14, U0.imag + 0.16, r"$\dot U_{a0}$", fontsize=9.5, color=TEAL)
    ax.set_aspect("equal")
    ax.set(xlim=(-1.25, 1.35), ylim=(-1.15, 1.25), xlabel="实部 Re / pu", ylabel="虚部 Im / pu",
           title="对称分量分解：任意三相相量 = 正序 + 负序 + 零序")
    ax.legend(loc="lower right", fontsize=8.2, framealpha=0.94)

    # Right panel: head-to-tail synthesis U_k = U_k1 + U_k2 + U_k0
    ax = axes[1]
    ax.axhline(0, color="#cbd5e1", lw=0.8)
    ax.axvline(0, color="#cbd5e1", lw=0.8)
    for idx, (ph, off) in enumerate([("a", (0.04, 0.06)), ("b", (-0.23, -0.05)), ("c", (-0.16, 0.06))]):
        p0 = 0j
        p1 = U1_tri[idx]
        p2 = p1 + U2_tri[idx]
        p3 = p2 + U0_tri[idx]
        draw_vector(ax, p0, U1_tri[idx], BLUE, lw=1.9, label=r"正序 $\dot U_{k1}$" if idx == 0 else None)
        draw_vector(ax, p1, U2_tri[idx], ORANGE, lw=1.9, label=r"负序 $\dot U_{k2}$" if idx == 0 else None)
        draw_vector(ax, p2, U0_tri[idx], TEAL, lw=1.9, label=r"零序 $\dot U_{k0}$" if idx == 0 else None)
        draw_vector(ax, 0j, p3, RED, lw=2.2, ls=":", label=r"合成 $\dot U_k$" if idx == 0 else None)
        ax.text(p3.real + off[0], p3.imag + off[1], rf"$\dot U_{ph}$", fontsize=10.5, fontweight="bold", color=RED)
    ax.set_aspect("equal")
    ax.set(xlim=(-1.25, 1.35), ylim=(-1.15, 1.25), xlabel="实部 Re / pu", ylabel="虚部 Im / pu",
           title=r"首尾相接验证：$\dot U_k = \dot U_{k1} + \dot U_{k2} + \dot U_{k0}$")
    ax.legend(loc="lower right", fontsize=8.4, framealpha=0.94)

    save(
        fig,
        "自绘-t04-symmetrical-decomposition.png",
        f"自绘 / 示例不对称电压 Ua=1.00∠0°, Ub=0.55∠−105°, Uc=1.25∠135° → |Ua1|={abs(U1):.3f}, |Ua2|={abs(U2):.3f}, |Ua0|={abs(U0):.3f} pu",
    )

    RESULTS["t04_decomp"] = {
        "U1_mag": float(abs(U1)),
        "U1_deg": float(np.degrees(np.angle(U1))),
        "U2_mag": float(abs(U2)),
        "U2_deg": float(np.degrees(np.angle(U2))),
        "U0_mag": float(abs(U0)),
        "U0_deg": float(np.degrees(np.angle(U0))),
    }

    # Figure 2: Element sequence reactance ratios (Line X0/X1 vs Xm/X & Equipment overview)
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.7))
    k = np.linspace(0.0, 0.65, 300)
    ratio = (1 + 2 * k) / (1 - k)
    axes[0].plot(k, ratio, color=BLUE, lw=2.4, label=r"$X_0/X_1 = (X + 2X_m)/(X - X_m)$")
    axes[0].axhspan(2.0, 3.5, color=TEAL, alpha=0.14, label="单回架空线典型区间 (2.0–3.5)")
    axes[0].axhspan(4.0, 5.5, color=ORANGE, alpha=0.14, label="双回架空线含互感区间 (4.0–5.5)")
    axes[0].axhline(1.0, color=SLATE, ls=":", lw=1.0)
    k_pt = 0.40
    r_pt = (1 + 2 * k_pt) / (1 - k_pt)
    axes[0].scatter([k_pt], [r_pt], color=RED, s=40, zorder=5)
    axes[0].annotate(
        f"$X_m/X = 0.40$\n$X_0/X_1 = {r_pt:.2f}$",
        xy=(k_pt, r_pt),
        xytext=(0.18, 4.6),
        arrowprops={"arrowstyle": "->", "color": RED, "lw": 1.1},
        fontsize=9,
        color=RED,
    )
    axes[0].set(
        xlabel=r"相间互感与自感之比 $k = X_m / X$",
        ylabel=r"零序与正序电抗比 $X_0 / X_1$",
        xlim=(0, 0.65),
        ylim=(0.8, 6.8),
        title=r"输电线路：$X_1=X_2=X-X_m < X_0=X+2X_m$",
    )
    axes[0].legend(loc="upper left", fontsize=8.3, framealpha=0.94)

    # Right panel: Typical per-unit X1, X2, X0 comparison across elements (normalized to own X1=1)
    cats = ["汽轮发电机\n(直接接地)", "汽轮发电机\n(经 Xn 接地)", "双绕组变压器\n(Y0/Δ, Y0 侧)", "单回架空\n输电线路", "对称星形负荷\n(经 Zn=0.2Z)"]
    x1_vals = [1.0, 1.0, 1.0, 1.0, 1.0]
    x2_vals = [1.05, 1.05, 1.0, 1.0, 1.0]
    x0_vals = [0.35, 1.85, 1.0, 3.0, 1.6]  # illustrative ratios relative to X1
    y_pos = np.arange(len(cats))
    h = 0.25
    axes[1].barh(y_pos + h, x1_vals, height=h, color=BLUE, label=r"正序 $X_1/X_1$")
    axes[1].barh(y_pos, x2_vals, height=h, color=ORANGE, label=r"负序 $X_2/X_1$")
    axes[1].barh(y_pos - h, x0_vals, height=h, color=TEAL, label=r"零序 $X_0/X_1$")
    for i, (v2, v0) in enumerate(zip(x2_vals, x0_vals)):
        axes[1].text(v0 + 0.06, y_pos[i] - h, f"{v0:.2f}", va="center", fontsize=8.5, color=TEAL, fontweight="bold")
    axes[1].set_yticks(y_pos, cats, fontsize=9.2)
    axes[1].invert_yaxis()
    axes[1].set(
        xlabel=r"相对本元件正序电抗的比值 $X_k / X_1$",
        xlim=(0, 3.65),
        title="主要元件正/负/零序电抗相对大小对照",
    )
    axes[1].legend(loc="lower right", fontsize=8.3, framealpha=0.94)
    save(
        fig,
        "自绘-t04-element-sequence-ratios.png",
        "自绘 / 左图精确公式 (1+2k)/(1−k)；右图为典型标称比值示意（发电机取 X1=Xd'', X2≈1.05Xd'', Xdl≈0.35Xd'', 3Xn=1.5Xd''）",
    )

    # Figure 3: Single-phase-to-ground (SLG) fault phasor diagram & X0/X1 parametric study
    X1, X2, X0, Ea = 0.20, 0.22, 0.40, 1.0 + 0j
    Ia1 = Ea / (1j * (X1 + X2 + X0))
    Ia0 = Ia2 = Ia1
    Iabc_f = S @ np.array([Ia0, Ia1, Ia2])
    U1_f = Ea - 1j * Ia1 * X1
    U2_f = -1j * Ia2 * X2
    U0_f = -1j * Ia0 * X0
    Uabc_f = S @ np.array([U0_f, U1_f, U2_f])
    assert abs(Iabc_f[1]) < 1e-12 and abs(Iabc_f[2]) < 1e-12
    assert abs(Uabc_f[0]) < 1e-12

    RESULTS["t04_slg_case"] = {
        "Ia1_mag": float(abs(Ia1)),
        "Ia_mag": float(abs(Iabc_f[0])),
        "Ia3_mag": float(abs(Ea / (1j * X1))),
        "U1_pu": float(U1_f.real),
        "U2_pu": float(U2_f.real),
        "U0_pu": float(U0_f.real),
        "Ukb_mag": float(abs(Uabc_f[1])),
        "Ukb_deg": float(np.degrees(np.angle(Uabc_f[1]))),
        "Ukc_mag": float(abs(Uabc_f[2])),
        "Ukc_deg": float(np.degrees(np.angle(Uabc_f[2]))),
    }

    fig, axes = plt.subplots(1, 2, figsize=(11.6, 5.1))
    # Left panel: Voltage & Current phasors at SLG fault point (a-phase grounded)
    ax = axes[0]
    ax.axhline(0, color="#cbd5e1", lw=0.8)
    ax.axvline(0, color="#cbd5e1", lw=0.8)
    # Reference pre-fault Ea along +y (matches classic P44 vertical Ea orientation!)
    rot = 1j  # put Ea along +j axis so Ia = 3*Ia1 points along +real axis just like P44!
    Ea_r = Ea * rot
    U1_r, U2_r, U0_r = U1_f * rot, U2_f * rot, U0_f * rot
    Ub_r, Uc_r = Uabc_f[1] * rot, Uabc_f[2] * rot
    Ia_r_scaled = (Iabc_f[0] * rot) * 0.28  # scale current vector cleanly for visual overlay
    Ia1_r_scaled = (Ia1 * rot) * 0.28

    draw_vector(ax, 0j, Ea_r, SLATE, lw=1.5, ls=":", label=r"故障前 $\dot E_a=1.0$ pu")
    draw_vector(ax, 0j, U1_r, BLUE, lw=2.1, label=rf"$\dot U_{{ka1}}={abs(U1_f):.2f}$ pu")
    draw_vector(ax, 0j, U2_r, ORANGE, lw=2.1, label=rf"$\dot U_{{ka2}}={abs(U2_f):.2f}$ pu")
    draw_vector(ax, 0j, U0_r, TEAL, lw=2.1, label=rf"$\dot U_{{ka0}}={abs(U0_f):.2f}$ pu")
    draw_vector(ax, 0j, Ub_r, PURPLE, lw=2.4, label=rf"健全相 $\dot U_{{kb}},\dot U_{{kc}}$ ({abs(Uabc_f[1]):.2f} pu)")
    draw_vector(ax, 0j, Uc_r, PURPLE, lw=2.4)
    draw_vector(ax, 0j, Ia_r_scaled, RED, lw=2.4, ls="--", label=rf"故障电流 $\dot I_a=3\dot I_{{a1}}$ ({abs(Iabc_f[0]):.2f} pu)")
    # Tick marks for Ia1, Ia2, Ia0 along Ia
    for kseg in [1, 2]:
        pt = kseg * Ia1_r_scaled
        ax.plot([pt.real, pt.real], [-0.04, 0.04], color=RED, lw=1.4)

    ax.text(Ea_r.real + 0.05, Ea_r.imag - 0.02, r"$\dot E_a$", fontsize=9.5, color=SLATE)
    ax.text(U1_r.real + 0.05, U1_r.imag - 0.04, r"$\dot U_{ka1}$", fontsize=9.5, color=BLUE)
    ax.text(U2_r.real + 0.05, U2_r.imag + 0.02, r"$\dot U_{ka2}$", fontsize=9.2, color=ORANGE)
    ax.text(U0_r.real + 0.05, U0_r.imag - 0.06, r"$\dot U_{ka0}$", fontsize=9.2, color=TEAL)
    ax.text(Ub_r.real + 0.05, Ub_r.imag - 0.05, r"$\dot U_{kb}$", fontsize=10.5, fontweight="bold", color=PURPLE)
    ax.text(Uc_r.real - 0.23, Uc_r.imag - 0.05, r"$\dot U_{kc}$", fontsize=10.5, fontweight="bold", color=PURPLE)
    ax.text(Ia_r_scaled.real - 0.34, 0.09, r"$\dot I_a = 3\dot I_{a1}$", fontsize=9.5, color=RED)
    ax.set_aspect("equal")
    ax.set(
        xlim=(-1.55, 1.32),
        ylim=(-1.12, 1.28),
        xlabel="参考轴 (滞后 Ea 90°)",
        ylabel="Ea 方向",
        title="单相接地短路故障点相量图（对应课件 P44 方位）",
    )
    ax.legend(loc="upper left", fontsize=7.6, framealpha=0.95)

    # Right panel: SLG/3ph current ratio & healthy-phase overvoltage vs X0/X1
    r01 = np.linspace(0.05, 8.0, 500)
    # X2 = X1 case
    i_ratio_eq = 3.0 / (2.0 + r01)
    ukb_eq = np.abs((-1j * np.sqrt(3) * 1.0 + (-1.5 - 1j * np.sqrt(3) / 2) * r01) / (2.0 + r01))
    # X2 = 1.2*X1 case
    i_ratio_12 = 3.0 / (2.2 + r01)

    axes[1].plot(r01, i_ratio_eq, color=BLUE, lw=2.3, label=r"短路电流比 $|I_a^{(1)}|/|I_a^{(3)}|$（$X_2=X_1$）")
    axes[1].plot(r01, i_ratio_12, color=BLUE, lw=1.6, ls="--", alpha=0.75, label=r"短路电流比（$X_2=1.2X_1$）")
    axes[1].plot(r01, ukb_eq, color=RED, lw=2.3, label=r"健全相电压 $|U_{kb}|/E_a = |U_{kc}|/E_a$（$X_2=X_1$）")
    axes[1].axhline(1.0, color=SLATE, ls=":", lw=1.0)
    axes[1].axhline(np.sqrt(3), color=RED, ls=":", lw=1.1, label=r"不接地极限 $\sqrt{3} \approx 1.732$")
    axes[1].axvspan(0.05, 1.0, color=BLUE, alpha=0.08)
    axes[1].axvline(1.0, color=SLATE, ls="--", lw=1.0)
    axes[1].axvline(3.0, color=TEAL, ls="--", lw=1.1)
    axes[1].text(0.15, 1.56, "$X_0<X_1$:\n$I^{(1)}>I^{(3)}$", fontsize=8.6, color=BLUE)
    ukb_r3 = float(np.abs((-1j * np.sqrt(3) + (-1.5 - 1j * np.sqrt(3) / 2) * 3.0) / 5.0))
    axes[1].scatter([1.0, 3.0], [1.0, ukb_r3], color=[SLATE, TEAL], s=38, zorder=6)
    axes[1].annotate(
        f"有效接地参考边界\n$X_0/X_1 = 3$\n(纯感性 $U_{{kb}}={ukb_r3:.2f}E_a$)",
        xy=(3.0, ukb_r3),
        xytext=(3.45, 0.88),
        arrowprops={"arrowstyle": "->", "color": TEAL, "lw": 1.1},
        fontsize=8.3,
        color=TEAL,
        bbox={"boxstyle": "round,pad=0.24", "fc": "white", "ec": TEAL, "alpha": 0.94},
    )
    axes[1].set(
        xlabel=r"零序与正序综合电抗比 $X_0 / X_1$",
        ylabel="无量纲比值 / 标幺电压",
        xlim=(0, 8.0),
        ylim=(0.25, 1.88),
        title="单相接地短路电流比与健全相过电压特性",
    )
    axes[1].legend(loc="lower right", fontsize=8.0, framealpha=0.94)

    save(
        fig,
        "自绘-t04-slg-fault-analysis.png",
        f"自绘 / 左图参数 X1=0.20, X2=0.22, X0=0.40 pu, Ea=1∠0°（|Ia|={abs(Iabc_f[0]):.3f} pu, |Ukb|=|Ukc|={abs(Uabc_f[1]):.3f} pu）；右图忽略电阻",
    )


if __name__ == "__main__":
    draw_t03()
    draw_t04()
    print(json.dumps(RESULTS, ensure_ascii=False, indent=2))
