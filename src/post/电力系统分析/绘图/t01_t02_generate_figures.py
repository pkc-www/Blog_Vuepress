r"""Generate supplementary Matplotlib figures and verify numerical examples for
Transient Lectures 1-2 (暂态01, 暂态02).

Run:
    python t01_t02_generate_figures.py

Dependencies: numpy, matplotlib. Figures are written to ../图片/.
All models and parameters are explicitly documented in captions and notes.
"""
from pathlib import Path
import json
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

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
        "font.size": 11,
        "axes.unicode_minus": False,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.alpha": 0.18,
        "figure.facecolor": "white",
        "savefig.facecolor": "white",
        "axes.titlepad": 12,
    }
)

BLUE, TEAL, ORANGE, RED, PURPLE, SLATE = (
    "#2563eb",
    "#0d9488",
    "#ea8b20",
    "#dc4654",
    "#7c3aed",
    "#475569",
)
RESULTS = {}


def save(fig, name, subtitle, bottom=0.068):
    fig.text(0.5, 0.015, subtitle, ha="center", fontsize=9.2, color="#526075")
    fig.tight_layout(rect=(0, bottom, 1, 1))
    fig.savefig(OUT / name, dpi=175)
    plt.close(fig)


# ---------------------------------------------------------------------------
# 暂态01 自绘图 1: 三类暂态过程的时间尺度与模型层级
# ---------------------------------------------------------------------------
def fig_t01_timescales():
    fig, ax = plt.subplots(figsize=(11.8, 5.0))
    ax.set_xscale("log")
    ax.set_xlim(5e-7, 2e3)
    ax.set_ylim(-0.25, 4.45)
    ax.set_yticks([])
    ax.spines["left"].set_visible(False)
    ax.grid(True, which="major", axis="x", alpha=0.25, ls="--")
    ax.grid(False, axis="y")

    bands = [
        (
            3.30,
            1e-6,
            2e-3,
            RED,
            "波过程（第一类电磁暂态）/ Wave Process",
            "分布参数行波方程 · 雷电/操作过电压",
            "right",
        ),
        (
            2.30,
            1e-3,
            3.0,
            ORANGE,
            "电磁暂态（第二类）/ Electromagnetic Transient",
            "瞬时值微分方程 u = L di/dt · 短路电流与磁链衰减",
            "inside",
        ),
        (
            1.30,
            1e-1,
            2.5e2,
            BLUE,
            "机电暂态 / Electromechanical Transient",
            "工频相量网络 + 转子摇摆方程 · 功角/频率/电压稳定",
            "inside",
        ),
        (
            0.30,
            1e1,
            1.5e3,
            TEAL,
            "稳态运行 / Steady State",
            "纯代数潮流方程 · 节点电压幅值与相角准静止",
            "left",
        ),
    ]

    for y, x0, x1, color, title_txt, desc_txt, placement in bands:
        ax.barh(
            y,
            x1 - x0,
            left=x0,
            height=0.66,
            color=color,
            alpha=0.15,
            edgecolor=color,
            lw=2.0,
        )
        x_mid = np.sqrt(x0 * x1)
        if placement == "right":
            ax.text(
                x1 * 1.45,
                y + 0.13,
                title_txt,
                va="center",
                ha="left",
                fontsize=10.2,
                fontweight="bold",
                color=color,
            )
            ax.text(
                x1 * 1.45,
                y - 0.14,
                desc_txt,
                va="center",
                ha="left",
                fontsize=9.0,
                color="#334155",
            )
        elif placement == "left":
            ax.text(
                x0 * 0.70,
                y + 0.13,
                title_txt,
                va="center",
                ha="right",
                fontsize=10.2,
                fontweight="bold",
                color=color,
            )
            ax.text(
                x0 * 0.70,
                y - 0.14,
                desc_txt,
                va="center",
                ha="right",
                fontsize=9.0,
                color="#334155",
            )
        else:
            ax.text(
                x_mid,
                y + 0.13,
                title_txt,
                va="center",
                ha="center",
                fontsize=9.8,
                fontweight="bold",
                color=color,
            )
            ax.text(
                x_mid,
                y - 0.14,
                desc_txt,
                va="center",
                ha="center",
                fontsize=8.8,
                color="#1e293b",
            )

    for xv in [1e-6, 1e-3, 2e-2, 1.0, 60.0]:
        ax.axvline(xv, color="#94a3b8", lw=0.9, ls=":", zorder=0)
    ax.text(
        2e-2,
        4.18,
        "20 ms (1工频周期, 50 Hz)",
        ha="center",
        va="top",
        fontsize=8.8,
        color=SLATE,
        bbox=dict(boxstyle="round,pad=0.22", fc="#f8fafc", ec="#cbd5e1", lw=0.8),
    )

    ax.set_xticks([1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1, 10, 100, 1000])
    ax.set_xticklabels(
        [
            r"$10^{-6}$",
            r"$10^{-5}$",
            r"$10^{-4}$",
            r"$10^{-3}$",
            r"$10^{-2}$",
            r"$10^{-1}$",
            r"$10^{0}$",
            r"$10^{1}$",
            r"$10^{2}$",
            r"$10^{3}$",
        ]
    )
    ax.set_xlabel("特征时间尺度 / Characteristic Time Scale (s, log scale)")
    ax.set_title(
        "电力系统三类暂态过程的时间尺度与模型对应 / Time Scales & Modeling Hierarchy"
    )
    save(
        fig,
        "自绘-t01-transient-timescales.png",
        "自绘 / 依据暂态01 P8、P11–P12 概念整理；时间区间为典型量级示意（工频 50 Hz 周期为 20 ms），不同过程存在过渡重叠",
    )


# ---------------------------------------------------------------------------
# 暂态01 自绘图 2: 凸极同步机各电感随转子位置角 θa 的周期变化
# ---------------------------------------------------------------------------
def fig_t01_inductances():
    theta = np.linspace(-np.pi, np.pi, 600)
    Ls, Lt, Ms = 1.0, 0.22, 0.42
    Mf, MQ = 1.05, 0.72
    Lf, MR = 1.25, 0.95

    Laa = Ls + Lt * np.cos(2 * theta)
    Lbb = Ls + Lt * np.cos(2 * (theta - 2 * np.pi / 3))
    Lab = -Ms - Lt * np.cos(2 * (theta + np.pi / 6))

    Laf = Mf * np.cos(theta)
    LaQ = -MQ * np.sin(theta)

    fig, axes = plt.subplots(1, 2, figsize=(11.8, 4.8))

    ax = axes[0]
    ax.plot(theta, Laa, color=BLUE, lw=2.3, label=r"$L_{aa}=L_s+L_t\cos 2\theta_a$")
    ax.plot(
        theta,
        Lbb,
        color=TEAL,
        lw=1.6,
        ls="--",
        label=r"$L_{bb}=L_s+L_t\cos 2(\theta_a-120^\circ)$",
    )
    ax.plot(
        theta,
        Lab,
        color=ORANGE,
        lw=2.3,
        label=r"$L_{ab}=-M_s-L_t\cos 2(\theta_a+30^\circ)$",
    )
    ax.axhline(Ls, color=BLUE, lw=0.8, ls=":", alpha=0.55)
    ax.axhline(-Ms, color=ORANGE, lw=0.8, ls=":", alpha=0.55)

    ax.scatter([0, np.pi / 2], [Ls + Lt, Ls - Lt], color=BLUE, zorder=5, s=38)
    ax.annotate(
        r"$L_{aa,\max}$ ($\theta_a=0$)",
        xy=(0, Ls + Lt),
        xytext=(0.50, 1.40),
        arrowprops=dict(arrowstyle="->", color=BLUE, lw=1.0),
        fontsize=9.0,
        color=BLUE,
    )
    ax.annotate(
        r"$L_{aa,\min}$ ($\pi/2$)",
        xy=(np.pi / 2, Ls - Lt),
        xytext=(1.75, 0.44),
        arrowprops=dict(arrowstyle="->", color=BLUE, lw=1.0),
        fontsize=8.8,
        color=BLUE,
    )
    ax.scatter(
        [np.pi / 3, 5 * np.pi / 6],
        [-Ms + Lt, -Ms - Lt],
        color=ORANGE,
        zorder=5,
        s=38,
    )
    ax.annotate(
        r"$|L_{ab}|_{\min}$ ($\pi/3$)",
        xy=(np.pi / 3, -Ms + Lt),
        xytext=(0.25, 0.06),
        arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1.0),
        fontsize=8.8,
        color=ORANGE,
    )
    ax.annotate(
        r"$|L_{ab}|_{\max}$ ($5\pi/6$)",
        xy=(5 * np.pi / 6, -Ms - Lt),
        xytext=(0.95, -0.88),
        arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1.0),
        fontsize=8.8,
        color=ORANGE,
    )
    ax.set_ylim(-1.02, 1.58)
    ax.set_title("定子自感与互感（周期 π）/ Stator Inductances", fontsize=11)

    ax = axes[1]
    ax.plot(theta, Laf, color=BLUE, lw=2.3, label=r"$L_{af}=M_f\cos\theta_a$（周期 $2\pi$）")
    ax.plot(theta, LaQ, color=RED, lw=2.3, label=r"$L_{aQ}=-M_Q\sin\theta_a$（周期 $2\pi$）")
    ax.axhline(Lf, color=TEAL, lw=2.0, ls="-.", label=r"$L_{ff}=L_f$（转子自感，常数）")
    ax.axhline(MR, color=PURPLE, lw=1.8, ls=":", label=r"$L_{fD}=M_R$（d轴转子互感，常数）")
    ax.axhline(0.0, color="#94a3b8", lw=0.9)
    ax.text(
        -2.98,
        0.14,
        r"$L_{fQ}=L_{DQ}\equiv 0$（d、q轴正交）",
        fontsize=8.8,
        color=SLATE,
        bbox=dict(boxstyle="round,pad=0.22", fc="#f8fafc", ec="#cbd5e1", lw=0.8),
    )
    ax.set_ylim(-1.22, 1.56)
    ax.set_title("定转子互感（周期 2π）与转子常电感 / Mutual & Rotor", fontsize=11)

    ticks = [-np.pi, -np.pi / 2, 0, np.pi / 2, np.pi]
    tick_lbls = [r"$-\pi$", r"$-\pi/2$", "0", r"$\pi/2$", r"$\pi$"]
    for ax in axes:
        ax.set_xticks(ticks)
        ax.set_xticklabels(tick_lbls)
        ax.set_xlabel(r"转子 d 轴相对 a 相绕组轴线电角度 $\theta_a$ / rad")
        ax.set_ylabel("电感值 / pu")
        ax.legend(loc="lower left", fontsize=8.5, framealpha=0.94)

    save(
        fig,
        "自绘-t01-inductance-variation.png",
        "自绘 / 示例凸极机标幺参数：Ls=1.0, Lt=0.22, Ms=0.42, Mf=1.05, MQ=0.72, Lf=1.25, MR=0.95；展示周期 π、2π 与常电感三类规律",
    )


# ---------------------------------------------------------------------------
# 暂态01 自绘图 3: 惯性时间常数 TJ 的物理含义与转子摇摆响应
# ---------------------------------------------------------------------------
def fig_t01_inertia_swing():
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.7))

    ax = axes[0]
    t1 = np.linspace(0, 11.5, 400)
    for tj, col, lbl in [
        (4.0, ORANGE, r"$T_J=4\ \mathrm{s}\ (H_J=2\ \mathrm{s})$，低惯量机组"),
        (8.0, BLUE, r"$T_J=8\ \mathrm{s}\ (H_J=4\ \mathrm{s})$，典型水/火电机组"),
        (10.0, TEAL, r"$T_J=10\ \mathrm{s}\ (H_J=5\ \mathrm{s})$，大惯量火电机组"),
    ]:
        w_ramp = np.where(t1 / tj <= 1.16, t1 / tj, np.nan)
        ax.plot(t1, w_ramp, color=col, lw=2.3, label=lbl)
        ax.scatter([tj], [1.0], color=col, zorder=5, s=46)
        ax.vlines(tj, 0, 1.0, color=col, ls=":", lw=1.2, alpha=0.75)
    ax.axhline(1.0, color="#64748b", ls="--", lw=1.1, label=r"额定转速 $\omega_*=1$")
    ax.annotate(
        r"施加额定转矩 $\Delta M_*=1$" + "\n由静止加速至额定转速耗时 " + r"$t_1=T_J$",
        xy=(4.0, 1.0),
        xytext=(5.1, 1.10),
        arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1.1),
        fontsize=8.9,
        color="#1e293b",
        bbox=dict(boxstyle="round,pad=0.25", fc="#fff7ed", ec=ORANGE, lw=0.8),
    )
    ax.set(
        xlim=(0, 11.5),
        ylim=(0, 1.28),
        xlabel="加速时间 t / s",
        ylabel=r"转速标幺值 $\omega_*=\Omega/\Omega_0$",
    )
    ax.set_title(r"$T_J$ 的物理含义 / Physical Meaning of $T_J$", fontsize=11)
    ax.legend(loc="lower right", fontsize=8.6, framealpha=0.94)

    ax = axes[1]
    w0 = 2 * np.pi * 50.0
    Pmax = 1.6
    Pm0 = 0.8
    dPm = 0.25
    D = 2.5
    delta0 = np.arcsin(Pm0 / Pmax)
    delta_final = np.arcsin((Pm0 + dPm) / Pmax)
    dt = 0.002
    t2 = np.arange(0, 6.0 + dt / 2, dt)

    swing_peaks = {}
    for tj, col, lbl in [
        (4.0, ORANGE, r"$T_J=4\ \mathrm{s}\ (H_J=2\ \mathrm{s})$"),
        (10.0, BLUE, r"$T_J=10\ \mathrm{s}\ (H_J=5\ \mathrm{s})$"),
    ]:
        state = np.array([delta0, 1.0])
        hist = np.zeros((len(t2), 2))

        def rhs(ti, s):
            d, w = s
            pm = Pm0 + (dPm if ti >= 0.3 else 0.0)
            pe = Pmax * np.sin(d)
            return np.array([(w - 1.0) * w0, (pm - pe - D * (w - 1.0)) / tj])

        for k in range(len(t2)):
            hist[k] = state
            if k < len(t2) - 1:
                k1 = rhs(t2[k], state)
                k2 = rhs(t2[k] + dt / 2, state + dt * k1 / 2)
                k3 = rhs(t2[k] + dt / 2, state + dt * k2 / 2)
                k4 = rhs(t2[k] + dt, state + dt * k3)
                state = state + dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6
        deg = np.degrees(hist[:, 0])
        ax.plot(t2, deg, color=col, lw=2.2, label=lbl)
        swing_peaks[f"TJ_{int(tj)}"] = {
            "peak_deg": float(np.max(deg)),
            "t_peak_s": float(t2[np.argmax(deg)]),
            "final_deg": float(np.degrees(delta_final)),
        }

    ax.axhline(
        np.degrees(delta_final),
        color=TEAL,
        ls="--",
        lw=1.1,
        label=rf"新稳态功角 $\delta_\infty={np.degrees(delta_final):.1f}^\circ$",
    )
    ax.axvline(0.3, color="#94a3b8", ls=":", lw=1.1)
    ax.text(
        3.25,
        54.6,
        r"$T_J$ 越大 → 初始加速更慢、摆动周期越长（$T_{\mathrm{osc}}\propto\sqrt{T_J}$）",
        ha="center",
        va="center",
        fontsize=8.6,
        color="#1e293b",
        bbox=dict(boxstyle="round,pad=0.22", fc="#f8fafc", ec="#cbd5e1", lw=0.8),
    )
    ax.set(
        xlim=(0, 6.0),
        ylim=(25, 58),
        xlabel="时间 t / s",
        ylabel=r"功角 $\delta$ / deg",
    )
    ax.set_title("阶跃扰动下的功角摇摆 / Step-Disturbance Swing", fontsize=11)
    ax.legend(loc="lower right", fontsize=8.6, framealpha=0.94)

    RESULTS["t01_swing_peaks"] = swing_peaks
    GD2_tm2 = 30.0
    n_rpm = 3000.0
    SB_MVA = 300.0
    TJ_exact = (GD2_tm2 * 1e3 / 4.0) * (2 * np.pi * n_rpm / 60.0) ** 2 / (SB_MVA * 1e6)
    TJ_slide_MVA = (2.74 * GD2_tm2 / (1e6 * SB_MVA)) * (n_rpm**2)
    RESULTS["t01_TJ_check"] = {
        "GD2_tm2": GD2_tm2,
        "n_rpm": n_rpm,
        "SB_MVA": SB_MVA,
        "TJ_exact_s": float(TJ_exact),
        "TJ_slide_MVA_s": float(TJ_slide_MVA),
        "pi2_over_3600": float(np.pi**2 / 3600.0),
    }

    save(
        fig,
        "自绘-t01-inertia-swing-response.png",
        "自绘 / 右图采用单机无穷大简化摇摆方程：f0=50 Hz, Pmax=1.6, Pm0=0.8, t=0.3 s 阶跃 +0.25 pu, 阻尼 D=2.5 (按 P_D=D(ω−1))",
    )


# ---------------------------------------------------------------------------
# 暂态02 自绘图 1: 派克变换对正序、负序、零序三相信号的效果
# ---------------------------------------------------------------------------
def park_matrix(theta_a):
    tb = theta_a - 2 * np.pi / 3
    tc = theta_a + 2 * np.pi / 3
    return (2.0 / 3.0) * np.array(
        [
            [np.cos(theta_a), np.cos(tb), np.cos(tc)],
            [-np.sin(theta_a), -np.sin(tb), -np.sin(tc)],
            [0.5, 0.5, 0.5],
        ]
    )


def fig_t02_park_waveforms():
    wt = np.linspace(0, 2 * np.pi, 500)
    delta = np.radians(30.0)
    theta_a = wt

    def apply_park(fa, fb, fc):
        dq0 = np.zeros((3, len(wt)))
        for k in range(len(wt)):
            dq0[:, k] = park_matrix(theta_a[k]) @ np.array([fa[k], fb[k], fc[k]])
        return dq0

    fa1 = np.cos(theta_a + delta)
    fb1 = np.cos(theta_a - 2 * np.pi / 3 + delta)
    fc1 = np.cos(theta_a + 2 * np.pi / 3 + delta)
    dq1 = apply_park(fa1, fb1, fc1)

    fa2 = np.cos(wt)
    fb2 = np.cos(wt + 2 * np.pi / 3)
    fc2 = np.cos(wt - 2 * np.pi / 3)
    dq2 = apply_park(fa2, fb2, fc2)

    fa3 = np.ones_like(wt)
    fb3 = np.ones_like(wt)
    fc3 = np.ones_like(wt)
    dq3 = apply_park(fa3, fb3, fc3)

    assert np.allclose(dq1[0], np.cos(delta), atol=1e-12)
    assert np.allclose(dq1[1], np.sin(delta), atol=1e-12)
    assert np.allclose(dq1[2], 0.0, atol=1e-12)
    assert np.allclose(dq2[0], np.cos(2 * wt), atol=1e-12)
    assert np.allclose(dq2[1], -np.sin(2 * wt), atol=1e-12)
    assert np.allclose(dq2[2], 0.0, atol=1e-12)
    assert np.allclose(dq3[0], 0.0, atol=1e-12)
    assert np.allclose(dq3[1], 0.0, atol=1e-12)
    assert np.allclose(dq3[2], 1.0, atol=1e-12)

    fig, axes = plt.subplots(1, 3, figsize=(12.2, 4.35), sharey=True)
    deg_x = np.degrees(wt)

    panels = [
        (
            axes[0],
            (fa1, fb1, fc1),
            dq1,
            r"(1) 对称正序 ($\delta=30^\circ$) → 直流",
            r"$f_d=\cos 30^\circ=0.866,\ f_q=0.5,\ f_0=0$",
        ),
        (
            axes[1],
            (fa2, fb2, fc2),
            dq2,
            r"(2) 对称负序 → 倍频 $2\omega$ 交流",
            r"$f_d=\cos 2\omega t,\ f_q=-\sin 2\omega t,\ f_0=0$",
        ),
        (
            axes[2],
            (fa3, fb3, fc3),
            dq3,
            r"(3) 同相零序 ($f_a=f_b=f_c=1$)",
            r"$f_d=0,\ f_q=0,\ f_0=1$",
        ),
    ]

    for idx, (ax, abc, dq, title_txt, note_txt) in enumerate(panels):
        ax.plot(deg_x, abc[0], color="#cbd5e1", lw=1.3, ls="-", label=r"$f_a$ (abc)")
        if idx < 2:
            ax.plot(deg_x, abc[1], color="#e2e8f0", lw=1.1, ls="--")
            ax.plot(deg_x, abc[2], color="#e2e8f0", lw=1.1, ls=":")
        ax.plot(deg_x, dq[0], color=BLUE, lw=2.3, label=r"$f_d$")
        ax.plot(deg_x, dq[1], color=ORANGE, lw=2.3, label=r"$f_q$")
        ax.plot(deg_x, dq[2], color=TEAL, lw=2.2, ls="-.", label=r"$f_0$")
        ax.axhline(0, color="#94a3b8", lw=0.8)
        ax.set_title(title_txt, fontsize=10.5)
        ax.set_xlabel(r"电角度 $\omega t$ / deg")
        ax.set_xticks([0, 90, 180, 270, 360])
        ax.text(
            180,
            -1.26,
            note_txt,
            ha="center",
            va="center",
            fontsize=8.6,
            color="#1e293b",
            bbox=dict(boxstyle="round,pad=0.22", fc="#f8fafc", ec="#cbd5e1", lw=0.8),
        )
        if idx == 0:
            ax.set_ylabel("信号幅值 / pu")
            ax.legend(
                loc="lower left",
                bbox_to_anchor=(0.01, 0.14),
                fontsize=8.5,
                ncol=2,
                framealpha=0.95,
            )
        elif idx == 2:
            ax.legend(loc="center right", fontsize=8.5, framealpha=0.95)

    axes[0].set_ylim(-1.45, 1.28)
    save(
        fig,
        "自绘-t02-park-transform-waveforms.png",
        "自绘 / 采用课件经典派克变换矩阵 C（系数 2/3，θa=ωt）；浅灰曲线为原 abc 波形，彩色曲线为变换后的 d、q、0 分量",
        bottom=0.075,
    )


# ---------------------------------------------------------------------------
# 暂态02 自绘图 2: 同步发电机模型阶数化简层级图 (7阶 -> 5阶 -> 3阶 -> 2阶 -> 经典2阶)
# ---------------------------------------------------------------------------
def fig_t02_model_hierarchy():
    fig, ax = plt.subplots(figsize=(11.8, 5.7))
    ax.set_xlim(0, 11.8)
    ax.set_ylim(0, 6.0)
    ax.axis("off")

    boxes = [
        (
            0.35,
            4.62,
            11.1,
            0.86,
            RED,
            "#fef2f2",
            "7 阶完整派克模型（忽略 0 轴）/ 7th-Order Park Model",
            r"状态变量：$\delta,\ \omega,\ \psi_d,\ \psi_q,\ \psi_f,\ \psi_D,\ \psi_Q$   |   含定子 $p\psi_d, p\psi_q$ 电磁暂态   |   适用：短路故障与电磁暂态仿真（EMT）",
        ),
        (
            0.35,
            3.26,
            11.1,
            0.82,
            ORANGE,
            "#fff7ed",
            "5 阶模型（计及次暂态电势变化）/ 5th-Order Subtransient Model (Eq. 2-1-98)",
            r"状态变量：$\delta,\ \omega,\ E_q',\ E_q'',\ E_d''$   |   端口电抗：$X_d'',\ X_q''$   |   适用：高精度机电暂态与阻尼分析",
        ),
        (
            0.35,
            1.92,
            11.1,
            0.80,
            BLUE,
            "#eff6ff",
            "3 阶模型（计及暂态电势变化）/ 3rd-Order Transient Model (Eq. 2-1-106)",
            r"状态变量：$\delta,\ \omega,\ E_q'$   |   端口电抗：$X_d',\ X_q$   |   适用：计及励磁调节（AVR）的暂态与静态稳定分析",
        ),
        (
            0.35,
            0.52,
            4.75,
            0.84,
            TEAL,
            "#f0fdfa",
            "2 阶凸极模型（$E_q'=$ 常数）",
            r"状态：$\delta,\ \omega$   |   保留暂态凸极 $X_q \neq X_d'$",
        ),
        (
            6.55,
            0.52,
            4.90,
            0.84,
            PURPLE,
            "#f5f3ff",
            "2 阶经典模型（$E'=$ 常数，Eq. 2-1-109）",
            r"状态：$\delta,\ \omega$   |   $\dot{U}_t=\dot{E}'-(R+jX_d')\dot{I}_t$",
        ),
    ]

    for x, y, w, h, ec, fc, title_txt, body_txt in boxes:
        patch = FancyBboxPatch(
            (x, y),
            w,
            h,
            boxstyle="round,pad=0.06,rounding_size=0.14",
            linewidth=1.8,
            edgecolor=ec,
            facecolor=fc,
        )
        ax.add_patch(patch)
        ax.text(
            x + 0.22,
            y + h - 0.25,
            title_txt,
            ha="left",
            va="center",
            fontsize=10.2,
            fontweight="bold",
            color=ec,
        )
        ax.text(
            x + 0.22,
            y + 0.23,
            body_txt,
            ha="left",
            va="center",
            fontsize=9.0,
            color="#1e293b",
        )

    def arrow_down(x, y_top, y_bot, label_txt):
        arr = FancyArrowPatch(
            (x, y_top),
            (x, y_bot),
            arrowstyle="-|>",
            mutation_scale=14,
            lw=1.7,
            color="#475569",
        )
        ax.add_patch(arr)
        ax.text(
            x + 0.20,
            0.5 * (y_top + y_bot),
            label_txt,
            ha="left",
            va="center",
            fontsize=8.9,
            color="#334155",
            bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="#cbd5e1", lw=0.75),
        )

    arrow_down(
        1.8,
        4.55,
        4.15,
        r"① 忽略定子变压器电势 $p\psi_d\approx p\psi_q\approx 0$；② 忽略转速变化对速度电势的影响 $\omega\psi_d\approx\psi_d,\ \omega\psi_q\approx\psi_q$",
    )
    arrow_down(
        1.8,
        3.19,
        2.79,
        r"③ 忽略 d、q 轴阻尼绕组 D、Q 的电磁暂态（另在摇摆方程中用阻尼项 $-D(\omega-1)$ 近似计入）",
    )
    arrow_down(
        1.8,
        1.85,
        1.43,
        r"④ 假设励磁调节或磁链守恒使 $E_q'=\mathrm{const}$",
    )

    arr_h = FancyArrowPatch(
        (5.18, 0.94),
        (6.47, 0.94),
        arrowstyle="-|>",
        mutation_scale=15,
        lw=1.8,
        color=PURPLE,
    )
    ax.add_patch(arr_h)
    ax.text(
        5.825,
        1.22,
        r"⑤ 忽略凸极 $X_q=X_d'$",
        ha="center",
        va="center",
        fontsize=8.5,
        color=PURPLE,
        fontweight="bold",
        bbox=dict(boxstyle="round,pad=0.16", fc="white", ec="#ddd6fe", lw=0.8),
    )

    ax.text(
        5.9,
        5.78,
        "同步发电机模型逐步化简路线（从电磁暂态到经典机电暂态）/ Generator Model Simplification Roadmap",
        ha="center",
        va="center",
        fontsize=11.6,
        fontweight="bold",
        color="#0f172a",
    )
    save(
        fig,
        "自绘-t02-model-order-hierarchy.png",
        "自绘 / 依据暂态02 P27–P34 整理；工程计算中从上到下阶数降低、步长增大，需按研究时间尺度与精度需求选型",
        bottom=0.048,
    )


# ---------------------------------------------------------------------------
# 暂态02 自绘图 3: 单机无穷大系统相量图与三种功角特性对比 (Eq, Eq', E')
# ---------------------------------------------------------------------------
def fig_t02_smib_power_angle():
    Xd, Xq, Xd_p = 1.20, 0.75, 0.30
    X_ext = 0.35
    Xd_s = Xd + X_ext
    Xq_s = Xq + X_ext
    Xdp_s = Xd_p + X_ext

    U = 1.0
    P0 = 0.75
    Q0 = 0.25
    I_bus = (P0 - 1j * Q0) / U
    EQ_bus = U + 1j * Xq_s * I_bus
    delta0 = np.angle(EQ_bus)

    rot = np.exp(1j * (np.pi / 2 - delta0))
    U_dq = U * rot
    I_dq = I_bus * rot
    Id0, Iq0 = I_dq.real, I_dq.imag
    Ud0, Uq0 = U_dq.real, U_dq.imag

    assert np.isclose(Ud0, U * np.sin(delta0))
    assert np.isclose(Uq0, U * np.cos(delta0))
    assert np.isclose(Iq0, Ud0 / Xq_s)

    Eq0 = Uq0 + Xd_s * Id0
    Eqp0 = Uq0 + Xdp_s * Id0
    EQ0 = abs(EQ_bus)
    Ep_dq = U_dq + 1j * Xdp_s * I_dq
    Ep0 = abs(Ep_dq)
    delta_p0 = np.angle(Ep_dq) - np.angle(U_dq)

    P_Eq_0 = (Eq0 * U / Xd_s) * np.sin(delta0) + 0.5 * U**2 * (
        1 / Xq_s - 1 / Xd_s
    ) * np.sin(2 * delta0)
    P_Eqp_0 = (Eqp0 * U / Xdp_s) * np.sin(delta0) - 0.5 * U**2 * (
        Xq_s - Xdp_s
    ) / (Xq_s * Xdp_s) * np.sin(2 * delta0)
    P_Ep_0 = (Ep0 * U / Xdp_s) * np.sin(delta_p0)
    assert np.isclose(P_Eq_0, P0, atol=1e-10)
    assert np.isclose(P_Eqp_0, P0, atol=1e-10)
    assert np.isclose(P_Ep_0, P0, atol=1e-10)

    deg = np.linspace(0, 180, 600)
    rad = np.radians(deg)
    P_Eq = (Eq0 * U / Xd_s) * np.sin(rad) + 0.5 * U**2 * (
        1 / Xq_s - 1 / Xd_s
    ) * np.sin(2 * rad)
    P_Eqp = (Eqp0 * U / Xdp_s) * np.sin(rad) - 0.5 * U**2 * (
        Xq_s - Xdp_s
    ) / (Xq_s * Xdp_s) * np.sin(2 * rad)
    P_Ep = (Ep0 * U / Xdp_s) * np.sin(rad)

    idx_max_Eq = int(np.argmax(P_Eq))
    idx_max_Eqp = int(np.argmax(P_Eqp))

    RESULTS["t02_smib_example"] = {
        "Xd_s": Xd_s,
        "Xq_s": Xq_s,
        "Xdp_s": Xdp_s,
        "U": U,
        "P0": P0,
        "Q0": Q0,
        "delta0_deg": float(np.degrees(delta0)),
        "delta_p0_deg": float(np.degrees(delta_p0)),
        "Ud0": float(Ud0),
        "Uq0": float(Uq0),
        "Id0": float(Id0),
        "Iq0": float(Iq0),
        "Eq0": float(Eq0),
        "EQ0": float(EQ0),
        "Eqp0": float(Eqp0),
        "Ep0": float(Ep0),
        "P_Eq_max": float(P_Eq[idx_max_Eq]),
        "delta_max_Eq_deg": float(deg[idx_max_Eq]),
        "P_Eqp_max": float(P_Eqp[idx_max_Eqp]),
        "delta_max_Eqp_deg": float(deg[idx_max_Eqp]),
        "P_Ep_max": float(Ep0 * U / Xdp_s),
    }

    fig, axes = plt.subplots(
        1, 2, figsize=(12.2, 5.1), gridspec_kw={"width_ratios": [1.05, 1.30]}
    )

    ax = axes[0]
    ax.set_aspect("equal", adjustable="box")
    ax.grid(True, alpha=0.15)
    ax.axhline(0, color="#64748b", lw=1.0)
    ax.axvline(0, color="#64748b", lw=1.0)

    def draw_vec(p0, p1, col, lw=2.0, ls="-"):
        ax.annotate(
            "",
            xy=(p1.real, p1.imag),
            xytext=(p0.real, p0.imag),
            arrowprops=dict(
                arrowstyle="-|>", color=col, lw=lw, ls=ls, shrinkA=0, shrinkB=0
            ),
        )

    ax.annotate(
        "",
        xy=(1.08, 0),
        xytext=(-0.08, 0),
        arrowprops=dict(arrowstyle="->", color="#334155", lw=1.2),
    )
    ax.annotate(
        "",
        xy=(0, 2.04),
        xytext=(0, -0.08),
        arrowprops=dict(arrowstyle="->", color="#334155", lw=1.2),
    )
    ax.text(
        1.06, -0.10, "d 轴 (实轴)", fontsize=9.2, ha="right", color="#334155", fontweight="bold"
    )
    ax.text(
        0.05, 1.98, "q 轴 (j 虚轴)", fontsize=9.2, ha="left", color="#334155", fontweight="bold"
    )

    draw_vec(0j, U_dq, "#0f172a", lw=2.2)
    draw_vec(0j, I_dq, TEAL, lw=2.0)
    draw_vec(U_dq, 1j * EQ0, ORANGE, lw=1.7, ls="--")
    draw_vec(U_dq, Ep_dq, PURPLE, lw=1.9, ls="-")
    draw_vec(0j, Ep_dq, PURPLE, lw=2.2)
    draw_vec(0j, 1j * Eqp0, BLUE, lw=2.1)
    draw_vec(0j, 1j * Eq0, RED, lw=1.9, ls="--")

    ax.plot([Ep_dq.real, 0], [Ep_dq.imag, Eqp0], color="#94a3b8", ls=":", lw=1.1)
    ax.plot([U_dq.real, U_dq.real], [0, U_dq.imag], color="#94a3b8", ls=":", lw=1.0)
    ax.plot([0, U_dq.real], [U_dq.imag, U_dq.imag], color="#94a3b8", ls=":", lw=1.0)

    ax.text(
        U_dq.real + 0.05, U_dq.imag - 0.02, r"$\dot{U}=1.0$", fontsize=9.6, fontweight="bold", color="#0f172a"
    )
    ax.text(
        I_dq.real + 0.05, I_dq.imag - 0.05, r"$\dot{I}$", fontsize=10.5, fontweight="bold", color=TEAL
    )
    # Non-overlapping placements for E', jXqΣI, jXd'ΣI
    ax.annotate(
        rf"$\dot{{E}}'={Ep0:.2f}$",
        xy=(Ep_dq.real, Ep_dq.imag),
        xytext=(Ep_dq.real + 0.28, Ep_dq.imag + 0.14),
        arrowprops=dict(arrowstyle="->", color=PURPLE, lw=1.0),
        fontsize=9.2,
        color=PURPLE,
        fontweight="bold",
    )
    ax.text(
        0.18,
        1.49,
        r"$jX_{q\Sigma}\dot{I}$",
        fontsize=8.8,
        color=ORANGE,
        ha="left",
        va="center",
    )
    ax.text(
        0.5 * (U_dq.real + Ep_dq.real) + 0.06,
        0.5 * (U_dq.imag + Ep_dq.imag) - 0.02,
        r"$jX_{d\Sigma}'\dot{I}$",
        fontsize=8.8,
        color=PURPLE,
    )
    ax.text(
        -0.05, Eq0, rf"$\dot{{E}}_q={Eq0:.2f}$", fontsize=9.1, ha="right", va="center", color=RED, fontweight="bold"
    )
    ax.text(
        -0.05, EQ0, rf"$\dot{{E}}_Q={EQ0:.2f}$", fontsize=9.1, ha="right", va="center", color=ORANGE, fontweight="bold"
    )
    ax.text(
        -0.05, Eqp0, rf"$\dot{{E}}_q'={Eqp0:.2f}$", fontsize=9.1, ha="right", va="center", color=BLUE, fontweight="bold"
    )

    th_u = np.angle(U_dq)
    th_ep = np.angle(Ep_dq)
    arc1 = np.linspace(th_u, np.pi / 2, 40)
    ax.plot(0.32 * np.cos(arc1), 0.32 * np.sin(arc1), color=RED, lw=1.4)
    ax.annotate(
        rf"$\delta_0={np.degrees(delta0):.1f}^\circ$",
        xy=(0.08, 0.31),
        xytext=(-0.54, 0.42),
        arrowprops=dict(arrowstyle="->", color=RED, lw=0.9),
        fontsize=8.6,
        color=RED,
    )
    arc2 = np.linspace(th_u, th_ep, 30)
    ax.plot(0.56 * np.cos(arc2), 0.56 * np.sin(arc2), color=PURPLE, lw=1.3)
    ax.annotate(
        rf"$\delta_0'={np.degrees(delta_p0):.1f}^\circ$",
        xy=(0.24, 0.51),
        xytext=(0.56, 0.62),
        arrowprops=dict(arrowstyle="->", color=PURPLE, lw=0.9),
        fontsize=8.6,
        color=PURPLE,
    )

    ax.set_xlim(-0.62, 1.15)
    ax.set_ylim(-0.16, 2.08)
    ax.set_title("单机无穷大系统精确相量图 / Scaled SMIB Phasor", fontsize=11)

    ax = axes[1]
    ax.plot(
        deg,
        P_Eq,
        color=RED,
        lw=2.3,
        label=rf"$P_{{E_q}}(\delta)$（$E_q={Eq0:.2f}$ 恒定，峰值 @{deg[idx_max_Eq]:.1f}°）",
    )
    ax.plot(
        deg,
        P_Eqp,
        color=BLUE,
        lw=2.4,
        label=rf"$P_{{E_q'}}(\delta)$（$E_q'={Eqp0:.2f}$ 恒定，峰值 @{deg[idx_max_Eqp]:.1f}°）",
    )
    ax.plot(
        deg,
        P_Ep,
        color=PURPLE,
        lw=2.1,
        ls="--",
        label=rf"$P_{{E'}}(\delta')$（经典 $E'={Ep0:.2f}$，峰值 @90.0°）",
    )
    ax.axvline(90, color="#94a3b8", ls=":", lw=1.2)
    ax.scatter([np.degrees(delta0)], [P0], color="#0f172a", zorder=6, s=52)
    ax.scatter([np.degrees(delta_p0)], [P0], color=PURPLE, zorder=6, s=46, marker="D")
    ax.scatter(
        [deg[idx_max_Eq], deg[idx_max_Eqp], 90.0],
        [P_Eq[idx_max_Eq], P_Eqp[idx_max_Eqp], Ep0 * U / Xdp_s],
        color=[RED, BLUE, PURPLE],
        zorder=5,
        s=42,
    )
    ax.annotate(
        rf"初始运行点 ($\delta_0={np.degrees(delta0):.1f}^\circ, P_0={P0}$)",
        xy=(np.degrees(delta0), P0),
        xytext=(58, 0.30),
        arrowprops=dict(arrowstyle="->", color="#0f172a", lw=1.1),
        fontsize=8.8,
        bbox=dict(boxstyle="round,pad=0.22", fc="#f8fafc", ec="#94a3b8", lw=0.8),
    )
    ax.annotate(
        rf"$\delta_0'={np.degrees(delta_p0):.1f}^\circ$",
        xy=(np.degrees(delta_p0), P0),
        xytext=(4.0, 1.05),
        arrowprops=dict(arrowstyle="->", color=PURPLE, lw=1.0),
        fontsize=8.6,
        color=PURPLE,
    )
    ax.annotate(
        r"凸极磁阻功率 $>0$" + "\n" + r"峰值左移 ($<90^\circ$)",
        xy=(deg[idx_max_Eq], P_Eq[idx_max_Eq]),
        xytext=(14, 1.56),
        arrowprops=dict(arrowstyle="->", color=RED, lw=1.0),
        fontsize=8.6,
        color=RED,
    )
    ax.annotate(
        r"暂态凸极 ($X_{q\Sigma}>X_{d\Sigma}'$)" + "\n" + r"峰值右移 ($>90^\circ$)",
        xy=(deg[idx_max_Eqp], P_Eqp[idx_max_Eqp]),
        xytext=(115, 2.02),
        arrowprops=dict(arrowstyle="->", color=BLUE, lw=1.0),
        fontsize=8.6,
        color=BLUE,
    )
    ax.set(
        xlim=(0, 180),
        ylim=(0, 2.38),
        xticks=[0, 30, 60, 90, 120, 150, 180],
        xlabel=r"功角 $\delta$（经典模型横轴为 $\delta'$）/ deg",
        ylabel="电磁功率 $P_e$ / pu",
    )
    ax.set_title("三种等值电势恒定下的功角特性对比 / Power-Angle Curves", fontsize=11)
    ax.legend(loc="upper left", fontsize=8.4, framealpha=0.94)

    save(
        fig,
        "自绘-t02-salient-power-angle-curves.png",
        "自绘 / 凸极水轮机 SMIB 算例：Xd=1.20, Xq=0.75, Xd'=0.30, X_T+X_L=0.35 pu；U=1.0, P0=0.75, Q0=0.25 pu（忽略电阻）",
    )


def main():
    fig_t01_timescales()
    fig_t01_inductances()
    fig_t01_inertia_swing()
    fig_t02_park_waveforms()
    fig_t02_model_hierarchy()
    fig_t02_smib_power_angle()
    print(json.dumps(RESULTS, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
