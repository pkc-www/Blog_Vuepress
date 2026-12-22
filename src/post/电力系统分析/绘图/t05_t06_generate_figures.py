"""Generate supplementary Matplotlib figures and verify numerical calculations
for Power System Analysis Transient Lectures 5-6 (暂态05 & 暂态06).

Run:
    python t05_t06_generate_figures.py

Dependencies: numpy, matplotlib. Figures are written to ../图片/.
Style matches generate_figures.py (clean white canvas, Microsoft YaHei / CJK,
explicit model & parameter captions).
"""
from pathlib import Path
import cmath
import math
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '图片'
OUT.mkdir(exist_ok=True)

available = {f.name for f in font_manager.fontManager.ttflist}
font = next((f for f in ['Microsoft YaHei', 'Noto Sans CJK SC', 'SimHei'] if f in available), 'DejaVu Sans')
plt.rcParams.update({
    'font.family': font,
    'font.size': 10.5,
    'axes.unicode_minus': False,
    'axes.spines.top': False,
    'axes.spines.right': False,
    'axes.grid': True,
    'grid.alpha': 0.18,
    'figure.facecolor': 'white',
    'savefig.facecolor': 'white',
    'axes.titlepad': 11,
})

BLUE = '#2563eb'
TEAL = '#0d9488'
ORANGE = '#ea8b20'
RED = '#dc4654'
PURPLE = '#7c3aed'
SLATE = '#64748b'


def save(fig, name, subtitle, rect=(0, 0.055, 1, 1)):
    fig.text(0.5, 0.012, subtitle, ha='center', fontsize=8.8, color='#526075')
    fig.tight_layout(rect=rect)
    fig.savefig(OUT / name, dpi=175)
    plt.close(fig)


# ============================================================================
# T05: Asymmetric Short-Circuit Analysis
# ============================================================================

def verify_t05_example():
    """Independently verify slide P19-P28 two-phase-to-ground example."""
    a = cmath.exp(1j * 2 * math.pi / 3)
    X1 = X2 = 0.18
    X0 = 0.22
    Xpar = X2 * X0 / (X2 + X0)
    Ia1 = 1.0 / (1j * (X1 + Xpar))
    Ia2 = -X0 / (X2 + X0) * Ia1
    Ia0 = -X2 / (X2 + X0) * Ia1
    Ib = Ia0 + a**2 * Ia1 + a * Ia2
    Ic = Ia0 + a * Ia1 + a**2 * Ia2
    Ig = Ib + Ic
    Uka0 = -1j * X0 * Ia0
    Uka = 3 * Uka0
    m11 = math.sqrt(3) * math.sqrt(1 - X2 * X0 / (X2 + X0) ** 2)
    assert abs(abs(Ib) - m11 * abs(Ia1)) < 1e-12
    assert abs(abs(Ic) - abs(Ib)) < 1e-12
    assert abs(Ia0 + Ia1 + Ia2) < 1e-12
    assert abs(Ig - 3 * Ia0) < 1e-12
    assert abs(Uka0 - (1.0 - 1j * X1 * Ia1)) < 1e-12
    print(f'[T05 verify] X1=X2=0.18, X0=0.22: Ia1={Ia1:.4f}, Ib={Ib:.4f} (|Ib|={abs(Ib):.4f} pu), Uka={Uka.real:.4f}')


def t05_fig1_fault_current_comparison():
    """Compare fault-current ratios I_F^(n)/I^(3) and m^(1,1) vs X0/X1."""
    r = np.linspace(0.05, 5.0, 500)  # r = X0 / X1, with X2 = X1
    i3 = np.ones_like(r)
    i2 = np.full_like(r, math.sqrt(3) / 2.0)  # sqrt(3)/(1+1) = 0.8660
    i1 = 3.0 / (2.0 + r)
    m11 = np.sqrt(3.0) * np.sqrt(1.0 - r / (1.0 + r) ** 2)
    x_delta_11 = r / (1.0 + r)
    i11 = m11 / (1.0 + x_delta_11)
    ig11 = (3.0 / (1.0 + r)) / (1.0 + x_delta_11)  # |3*Ia0| / I^(3) = 3 / (1 + 2r)

    fig, axes = plt.subplots(1, 2, figsize=(11.4, 4.9))

    # Left: Fault current ratio vs X0/X1
    ax = axes[0]
    ax.plot(r, i3, color=SLATE, ls='--', lw=1.8, label=r'三相短路 $I^{(3)}/I^{(3)} = 1$')
    ax.plot(r, i1, color=RED, lw=2.3, label=r'单相接地 $I^{(1)}/I^{(3)} = \frac{3}{2+X_0/X_1}$')
    ax.plot(r, i11, color=BLUE, lw=2.3, label=r'两相接地故障相 $I^{(1,1)}/I^{(3)}$')
    ax.plot(r, i2, color=ORANGE, lw=2.1, ls='-.', label=r'两相直接短路 $I^{(2)}/I^{(3)} = \frac{\sqrt{3}}{2}\approx 0.866$')
    ax.plot(r, ig11, color=TEAL, lw=1.9, ls=':', label=r'两相接地入地电流 $I_g^{(1,1)}/I^{(3)}$')

    ax.axvspan(0.05, 1.0, color=RED, alpha=0.07)
    ax.axvline(1.0, color=RED, ls=':', lw=1.2)
    ax.scatter([1.0], [1.0], color=RED, s=42, zorder=6)
    ax.annotate('$X_0 < X_1$ 时：\n$I^{(1)},\\,I^{(1,1)} > I^{(3)}$',
                xy=(0.55, 1.18), xytext=(1.12, 1.38),
                arrowprops={'arrowstyle': '->', 'color': RED, 'lw': 1.2},
                color=RED, fontsize=9.2, fontweight='bold')

    # Mark slide example point X0/X1 = 0.22/0.18 = 1.2222
    r_ex = 0.22 / 0.18
    i11_ex = (math.sqrt(3) * math.sqrt(1 - r_ex / (1 + r_ex) ** 2)) / (1 + r_ex / (1 + r_ex))
    ax.scatter([r_ex], [i11_ex], color=BLUE, s=48, zorder=7, edgecolor='white', lw=1.0)
    ax.annotate(f'课件算例\n$X_0/X_1=1.22$\n$I^{{(1,1)}}/I^{{(3)}}={i11_ex:.3f}$',
                xy=(r_ex, i11_ex), xytext=(2.15, 0.56),
                arrowprops={'arrowstyle': '->', 'color': BLUE, 'lw': 1.2},
                color=BLUE, fontsize=9,
                bbox={'boxstyle': 'round,pad=0.25', 'fc': 'white', 'ec': BLUE, 'alpha': 0.9})

    ax.set(xlim=(0, 5.0), ylim=(0.25, 1.60),
           xlabel=r'零序与正序电抗比 $X_0 / X_1$（设 $X_2 = X_1$）',
           ylabel=r'故障电流相对值 $I_F^{(n)} / I^{(3)}$',
           title='各类金属性短路电流与 $X_0/X_1$ 的关系')
    ax.legend(loc='upper right', fontsize=8.4, framealpha=0.92)

    # Right: Proportionality factor m^(n)
    ax2 = axes[1]
    r2 = np.logspace(-1.3, 1.3, 400)  # X0/X2 from 0.05 to 20
    m11_log = np.sqrt(3.0) * np.sqrt(1.0 - r2 / (1.0 + r2) ** 2)
    ax2.semilogx(r2, m11_log, color=BLUE, lw=2.4,
                 label=r'$m^{(1,1)} = \sqrt{3}\sqrt{1 - \frac{X_2 X_0}{(X_2+X_0)^2}}$')
    ax2.axhline(3.0, color=RED, ls='--', lw=1.6, label=r'单相接地 $m^{(1)} = 3$')
    ax2.axhline(math.sqrt(3), color=ORANGE, ls='-.', lw=1.6, label=r'两相短路 $m^{(2)} = \sqrt{3}\approx 1.732$')
    ax2.axhline(1.0, color=SLATE, ls=':', lw=1.6, label=r'三相短路 $m^{(3)} = 1$')
    ax2.scatter([1.0], [1.5], color=TEAL, s=50, zorder=6)
    ax2.annotate(r'极小值点：$X_0 = X_2$ 时 $m^{(1,1)} = 1.5$',
                 xy=(1.0, 1.5), xytext=(0.14, 1.16),
                 arrowprops={'arrowstyle': '->', 'color': TEAL, 'lw': 1.2},
                 color=TEAL, fontsize=9.3, fontweight='bold')
    ax2.annotate(r'$X_0 \to \infty$（不接地）：' + '\n' + r'趋近两相短路 $m^{(2)}=\sqrt{3}$',
                 xy=(12.0, 1.68), xytext=(1.8, 2.22),
                 arrowprops={'arrowstyle': '->', 'color': ORANGE, 'lw': 1.1},
                 color='#b45309', fontsize=8.8)

    ax2.set(xlim=(0.05, 20), ylim=(0.8, 3.25),
            xlabel=r'零序与负序电抗比 $X_0 / X_2$（对数坐标）',
            ylabel=r'比例系数 $m^{(n)} = I_F^{(n)} / I_{a1}^{(n)}$',
            title=r'正序等效定则比例系数 $m^{(n)}$ 变化规律')
    ax2.legend(loc='center left', bbox_to_anchor=(0.01, 0.72), fontsize=8.5, framealpha=0.92)

    save(fig, '自绘-t05-fault-current-comparison.png',
         '自绘 / 金属性短路正序等效定则：设 X2=X1、Ea=1.0 pu；仅 X0<X1 时单相或两相接地电流超过三相短路电流')


def _draw_phasor(ax, z, label, color, lw=2.1, offset=(0.0, 0.0), ha='center', va='center', ls='-'):
    ax.annotate('', xy=(z.real, z.imag), xytext=(0, 0),
                arrowprops={'arrowstyle': '-|>', 'color': color, 'lw': lw, 'ls': ls, 'mutation_scale': 13})
    ax.text(z.real + offset[0], z.imag + offset[1], label, color=color,
            fontsize=9.2, fontweight='bold', ha=ha, va=va)


def t05_fig2_fault_phasors():
    """Three-panel fault-point voltage & current phasors for SLG, LL, DLG at X1=X2=0.18, X0=0.22."""
    a = cmath.exp(1j * 2 * math.pi / 3)
    X1, X2, X0 = 0.18, 0.18, 0.22
    E = 1.0 + 0j

    # 1. SLG (phase a grounded)
    Ia1_1 = E / (1j * (X1 + X2 + X0))
    Ia_1 = 3 * Ia1_1
    Uka1_1 = E - 1j * X1 * Ia1_1
    Uka2_1 = -1j * X2 * Ia1_1
    Uka0_1 = -1j * X0 * Ia1_1
    Ukb_1 = Uka0_1 + a**2 * Uka1_1 + a * Uka2_1
    Ukc_1 = Uka0_1 + a * Uka1_1 + a**2 * Uka2_1

    # 2. LL (b-c shorted)
    Ia1_2 = E / (1j * (X1 + X2))
    Ib_2 = (a**2 - a) * Ia1_2
    Ic_2 = -Ib_2
    Uka1_2 = X2 / (X1 + X2) * E
    Uka_2 = 2 * Uka1_2
    Ukb_2 = -Uka1_2

    # 3. DLG (b-c-g shorted)
    Xpar = X2 * X0 / (X2 + X0)
    Ia1_11 = E / (1j * (X1 + Xpar))
    Ia2_11 = -X0 / (X2 + X0) * Ia1_11
    Ia0_11 = -X2 / (X2 + X0) * Ia1_11
    Ib_11 = Ia0_11 + a**2 * Ia1_11 + a * Ia2_11
    Ic_11 = Ia0_11 + a * Ia1_11 + a**2 * Ia2_11
    Ig_11 = Ib_11 + Ic_11
    Uka_11 = 3 * (-1j * X0 * Ia0_11)

    fig, axes = plt.subplots(2, 3, figsize=(11.6, 7.2))

    # Top row: Voltage phasors (unit circle = pre-fault Ea, Eb, Ec)
    theta = np.linspace(0, 2 * np.pi, 200)
    v_titles = [
        r'单相接地 $F^{(1)}$（$a$相接地）：电压相量',
        r'两相短路 $F^{(2)}$（$b,c$相短接）：电压相量',
        r'两相接地 $F^{(1,1)}$（$b,c$相接地）：电压相量',
    ]
    for ax, title in zip(axes[0], v_titles):
        ax.plot(np.cos(theta), np.sin(theta), color='#cbd5e1', ls=':', lw=1.1)
        ax.axhline(0, color='#94a3b8', lw=0.7)
        ax.axvline(0, color='#94a3b8', lw=0.7)
        for z_pre, lbl in [(1.0 + 0j, ''), (a**2, ''), (a, '')]:
            ax.plot([0, z_pre.real], [0, z_pre.imag], color='#cbd5e1', ls='--', lw=1.0)
        ax.set_aspect('equal')
        ax.set(xlim=(-1.35, 1.38), ylim=(-1.32, 1.32), title=title, xlabel='实部 / pu')
    axes[0, 0].set_ylabel('虚部 / pu')

    # Panel (0,0): SLG voltages
    axes[0, 0].scatter([0], [0], color=RED, s=42, zorder=6)
    axes[0, 0].text(0.16, 0.14, r'$\dot{U}_{ka}=0$', color=RED, fontsize=9.2, fontweight='bold')
    _draw_phasor(axes[0, 0], Ukb_1, r'$\dot{U}_{kb}$' + f'\n({abs(Ukb_1):.2f})', BLUE, offset=(-0.18, -0.15))
    _draw_phasor(axes[0, 0], Ukc_1, r'$\dot{U}_{kc}$' + f'\n({abs(Ukc_1):.2f})', TEAL, offset=(-0.18, 0.16))
    axes[0, 0].text(1.03, -0.14, r'$\dot{E}_a$', color=SLATE, fontsize=8.8)

    # Panel (0,1): LL voltages
    _draw_phasor(axes[0, 1], Uka_2, r'$\dot{U}_{ka}=1.00$', RED, offset=(0.0, 0.16))
    _draw_phasor(axes[0, 1], Ukb_2, r'$\dot{U}_{kb}=\dot{U}_{kc}=-0.50$', BLUE, offset=(-0.10, -0.22))

    # Panel (0,2): DLG voltages
    _draw_phasor(axes[0, 2], Uka_11, r'$\dot{U}_{ka}=$' + f'{Uka_11.real:.2f}', RED, offset=(-0.15, 0.18))
    axes[0, 2].scatter([0], [0], color=BLUE, s=42, zorder=6)
    axes[0, 2].text(-0.62, -0.24, r'$\dot{U}_{kb}=\dot{U}_{kc}=0$', color=BLUE, fontsize=9.2, fontweight='bold')

    # Bottom row: Current phasors
    c_titles = [
        r'单相接地 $F^{(1)}$：电流相量',
        r'两相短路 $F^{(2)}$：电流相量',
        r'两相接地 $F^{(1,1)}$：电流相量（课件算例）',
    ]
    for ax, title in zip(axes[1], c_titles):
        ax.axhline(0, color='#94a3b8', lw=0.7)
        ax.axvline(0, color='#94a3b8', lw=0.7)
        ax.set_aspect('equal')
        ax.set(xlim=(-6.5, 6.5), ylim=(-6.5, 7.0), title=title, xlabel='实部 / pu')
    axes[1, 0].set_ylabel('虚部 / pu')

    # Panel (1,0): SLG currents
    _draw_phasor(axes[1, 0], Ia_1, r'$\dot{I}_a=-j$' + f'{abs(Ia_1):.2f}', RED, offset=(2.1, -0.2))
    _draw_phasor(axes[1, 0], Ia1_1, r'$\dot{I}_{a1}=\dot{I}_{a2}=\dot{I}_{a0}$', PURPLE, lw=1.7, ls='--', offset=(-3.0, -0.35))
    axes[1, 0].text(1.0, 4.0, r'$\dot{I}_b = \dot{I}_c = 0$', color=SLATE, fontsize=9.2)

    # Panel (1,1): LL currents
    _draw_phasor(axes[1, 1], Ib_2, r'$\dot{I}_b=$' + f'{Ib_2.real:.2f}', BLUE, offset=(0.4, 1.1))
    _draw_phasor(axes[1, 1], Ic_2, r'$\dot{I}_c=$' + f'+{Ic_2.real:.2f}', TEAL, offset=(-0.4, 1.1))
    _draw_phasor(axes[1, 1], Ia1_2, r'$\dot{I}_{a1}$', RED, lw=1.6, ls='--', offset=(0.85, -0.4))
    _draw_phasor(axes[1, 1], -Ia1_2, r'$\dot{I}_{a2}$', ORANGE, lw=1.6, ls='--', offset=(0.85, 0.4))
    axes[1, 1].text(-5.9, -5.1, r'$\dot{I}_a = 0,\ \dot{I}_{a0}=0$', color=SLATE, fontsize=9.0)

    # Panel (1,2): DLG currents
    _draw_phasor(axes[1, 2], Ib_11, r'$\dot{I}_b$' + f'\n({abs(Ib_11):.2f})', BLUE, offset=(-0.15, 1.45))
    _draw_phasor(axes[1, 2], Ic_11, r'$\dot{I}_c$' + f'\n({abs(Ic_11):.2f})', TEAL, offset=(0.15, 1.45))
    _draw_phasor(axes[1, 2], Ig_11, r'$\dot{I}_g=3\dot{I}_{a0}$' + f' ({abs(Ig_11):.2f})', ORANGE, lw=2.0, offset=(0.0, 0.95))
    _draw_phasor(axes[1, 2], Ia1_11, r'$\dot{I}_{a1}=-j3.58$', RED, lw=1.6, ls='--', offset=(2.3, -0.35))
    axes[1, 2].text(-5.9, -5.3, r'$\dot{I}_a = 0$', color=SLATE, fontsize=9.0)

    save(fig, '自绘-t05-fault-phasors.png',
         '自绘 / 统一取课件算例参数 X1=X2=0.18、X0=0.22、Ea=1.0∠0° pu；上排虚线圆为故障前三相电动势基准圆',
         rect=(0, 0.04, 1, 1))


def t05_fig3_arc_impedance_effect():
    """Effect of transition/arc resistance Rf on fault currents and voltages."""
    X1, X2, X0 = 0.18, 0.18, 0.22
    E = 1.0 + 0j
    a = cmath.exp(1j * 2 * math.pi / 3)
    rf = np.linspace(0.0, 1.2, 400)

    I_slg, I_ll, I_dlg_b, I_dlg_c, I_dlg_g = [], [], [], [], []
    U_slg_a, U_dlg_a, U_dlg_b = [], [], []

    for R in rf:
        # SLG through Rf: 3Rf in series
        Ia1 = E / (1j * (X1 + X2 + X0) + 3 * R)
        I_slg.append(3 * abs(Ia1))
        U_slg_a.append(abs(3 * R * Ia1))  # Uka = Rf * Ia = 3 Rf Ia1

        # LL through Rf: Rf between K1 and K2
        Ia1_ll = E / (1j * (X1 + X2) + R)
        I_ll.append(math.sqrt(3) * abs(Ia1_ll))

        # DLG through Rf: 3Rf in series with jX0
        Z0_eff = 1j * X0 + 3 * R
        Z2 = 1j * X2
        Zpar = (Z2 * Z0_eff) / (Z2 + Z0_eff)
        Ia1_d = E / (1j * X1 + Zpar)
        Ia2_d = -Z0_eff / (Z2 + Z0_eff) * Ia1_d
        Ia0_d = -Z2 / (Z2 + Z0_eff) * Ia1_d
        Ib_d = Ia0_d + a**2 * Ia1_d + a * Ia2_d
        Ic_d = Ia0_d + a * Ia1_d + a**2 * Ia2_d
        Ig_d = 3 * Ia0_d
        Uka1_d = E - 1j * X1 * Ia1_d
        Uka2_d = Uka1_d
        Uka0_d = -1j * X0 * Ia0_d
        Uka_d = Uka0_d + Uka1_d + Uka2_d
        Ukb_d = Uka0_d + a**2 * Uka1_d + a * Uka2_d
        I_dlg_b.append(abs(Ib_d))
        I_dlg_c.append(abs(Ic_d))
        I_dlg_g.append(abs(Ig_d))
        U_dlg_a.append(abs(Uka_d))
        U_dlg_b.append(abs(Ukb_d))

    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.9))

    # Left: Fault current magnitude vs Rf
    ax = axes[0]
    ax.plot(rf, I_slg, color=RED, lw=2.3, label=r'单相接地 $I^{(1)}$（串入 $3R_f$）')
    ax.plot(rf, I_ll, color=ORANGE, lw=2.2, label=r'两相短路 $I^{(2)}$（串入 $R_f$）')
    ax.plot(rf, I_dlg_b, color=BLUE, lw=2.3, label=r'两相接地 $I_b^{(1,1)}$（零序串 $3R_f$）')
    ax.plot(rf, I_dlg_c, color=PURPLE, lw=2.0, ls='-.', label=r'两相接地 $I_c^{(1,1)}$（阻感相移不对称）')
    ax.plot(rf, I_dlg_g, color=TEAL, lw=2.0, ls='--', label=r'两相接地入地电流 $I_g^{(1,1)}=3I_{a0}$')
    i_ll_metal = math.sqrt(3) / (X1 + X2)
    ax.axhline(i_ll_metal, color=SLATE, ls=':', lw=1.3, label=rf'金属性两相短路极限 $I^{{(2)}}(0)={i_ll_metal:.2f}$')
    ax.annotate(r'$R_f \to \infty$：零序支路开路' + '\n' + r'$I_b^{(1,1)},I_c^{(1,1)} \to I^{(2)}(0)$，$I_g \to 0$',
                xy=(0.98, I_dlg_b[int(0.98 / 1.2 * 399)]), xytext=(0.42, 6.22),
                arrowprops={'arrowstyle': '->', 'color': BLUE, 'lw': 1.2},
                color=BLUE, fontsize=8.6,
                bbox={'boxstyle': 'round,pad=0.25', 'fc': 'white', 'ec': BLUE, 'alpha': 0.94})
    ax.set(xlim=(0, 1.2), ylim=(0, 7.25),
           xlabel=r'过渡/电弧电阻 $R_f$ / pu（设 $Z_f = R_f$）',
           ylabel='短路电流幅值 / pu',
           title='过渡电阻对三类不对称短路电流的影响')
    ax.legend(loc='center right', bbox_to_anchor=(0.99, 0.44), fontsize=7.9, framealpha=0.94)

    # Right: Fault-point voltages vs Rf
    ax2 = axes[1]
    ax2.plot(rf, U_slg_a, color=RED, lw=2.3, label=r'单相接地故障相 $|U_{ka}^{(1)}| = R_f I_a$')
    ax2.plot(rf, U_dlg_a, color=BLUE, lw=2.3, label=r'两相接地健全相 $|U_{ka}^{(1,1)}|$')
    ax2.plot(rf, U_dlg_b, color=TEAL, lw=2.2, ls='--', label=r'两相接地故障相 $|U_{kb}^{(1,1)}|=|U_{kc}^{(1,1)}|$')
    ax2.axhline(1.0, color=SLATE, ls=':', lw=1.2, label='正常相电压 1.0 pu')
    ax2.axhline(0.5, color=ORANGE, ls=':', lw=1.2, label='金属性两相短路故障相电压 0.5 pu')
    ax2.set(xlim=(0, 1.2), ylim=(0, 1.18),
            xlabel=r'过渡/电弧电阻 $R_f$ / pu',
            ylabel='故障点相电压幅值 / pu',
            title='过渡电阻对故障点相电压的影响')
    ax2.legend(loc='lower right', fontsize=8.4, framealpha=0.92)

    save(fig, '自绘-t05-arc-impedance-effect.png',
         '自绘 / 非金属性短路（Zf=Rf）：基准参数 X1=X2=0.18、X0=0.22、Ea=1.0 pu；展示 3Zf 与 Zf 串联位置的本质区别')


# ============================================================================
# T06: Static Stability Analysis
# ============================================================================

def simulate_smib(delta0_deg, domega0, D, Pmax=1.60, P0=0.80, TJ=8.0, f0=50.0, t_end=6.0, dt=0.002):
    """Integrate nonlinear SMIB swing equations using RK4:
        d(delta)/dt = (omega - 1)*w0
        TJ * d(omega)/dt = P0 - Pmax*sin(delta) - D*(omega - 1)
    where delta is in radians, omega is in pu (synchronous = 1.0).
    """
    w0 = 2.0 * math.pi * f0
    t = np.arange(0.0, t_end + dt / 2, dt)
    y = np.zeros((len(t), 2))  # [delta_rad, dw_pu]
    y[0] = [math.radians(delta0_deg), domega0]

    def rhs(s):
        d, dw = s
        return np.array([dw * w0, (P0 - Pmax * math.sin(d) - D * dw) / TJ])

    for k in range(len(t) - 1):
        s = y[k]
        if s[0] > math.radians(260) or s[0] < math.radians(-40):
            y[k + 1:] = np.nan
            break
        k1 = rhs(s)
        k2 = rhs(s + 0.5 * dt * k1)
        k3 = rhs(s + 0.5 * dt * k2)
        k4 = rhs(s + dt * k3)
        y[k + 1] = s + (dt / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)
    return t, np.degrees(y[:, 0]), y[:, 1]


def verify_t06_example():
    """Verify SMIB canonical educational example."""
    Eq, U, Xd_sum, P0, TJ, f0, D = 1.28, 1.0, 0.80, 0.80, 8.0, 50.0, 12.0
    w0 = 2 * math.pi * f0
    Pmax = Eq * U / Xd_sum
    da = math.asin(P0 / Pmax)
    db = math.pi - da
    Sa = Pmax * math.cos(da)
    Sb = Pmax * math.cos(db)
    Kp = (Pmax - P0) / P0 * 100.0
    wn = math.sqrt(Sa * w0 / TJ)
    alpha = -D / (2 * TJ)
    wd = math.sqrt(Sa * w0 / TJ - alpha ** 2)
    sig_b = math.sqrt(-Sb * w0 / TJ)
    assert abs(Pmax - 1.60) < 1e-12
    assert abs(math.degrees(da) - 30.0) < 1e-12
    assert abs(Kp - 100.0) < 1e-12
    print(f'[T06 verify] Pmax={Pmax:.2f}, da={math.degrees(da):.1f}°, db={math.degrees(db):.1f}°, '
          f'Sa={Sa:.4f}, wn={wn:.4f} rad/s (fn={wn/(2*math.pi):.3f} Hz), '
          f'damped(D={D}): {alpha:.2f}±j{wd:.4f}, sig_b={sig_b:.4f}')


def t06_fig1_power_angle_and_measures():
    """Left: P(delta) and S_Eq(delta) with reserve margin Kp.
    Right: Measures to improve static stability & excitation regimes.
    """
    deg = np.linspace(0, 180, 500)
    rad = np.radians(deg)
    Pmax = 1.60
    P0 = 0.80
    P_eq = Pmax * np.sin(rad)
    S_eq = Pmax * np.cos(rad)

    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.9))

    # Left: P_Eq(delta) and S_Eq(delta)
    ax = axes[0]
    ax.axvspan(0, 90, color=TEAL, alpha=0.07)
    ax.axvspan(90, 180, color=RED, alpha=0.06)
    ax.plot(deg, P_eq, color=BLUE, lw=2.5, label=r'功角特性 $P_{E_q}(\delta)=\frac{E_q U}{X_{d\Sigma}}\sin\delta$')
    ax.plot(deg, S_eq, color=PURPLE, lw=1.9, ls='--', label=r'同步功率系数 $S_{E_q}(\delta)=\frac{\mathrm{d}P_{E_q}}{\mathrm{d}\delta}$')
    ax.axhline(P0, color=ORANGE, lw=1.8, label=r'机械功率 $P_m = P_0 = 0.80$ pu')
    ax.axhline(0, color='#64748b', lw=0.8)
    ax.axvline(90, color=RED, ls=':', lw=1.3)

    ax.scatter([30, 150, 90], [P0, P0, Pmax], color=[TEAL, RED, BLUE], s=52, zorder=6)
    ax.annotate(r'稳定平衡点 $a$ ($\delta_a=30^\circ$)' + '\n' + r'$S_{E_q}=+1.39 > 0$',
                xy=(30, P0), xytext=(5, 0.08),
                arrowprops={'arrowstyle': '->', 'color': TEAL, 'lw': 1.2},
                color=TEAL, fontsize=8.5, fontweight='bold',
                bbox={'boxstyle': 'round,pad=0.22', 'fc': 'white', 'ec': TEAL, 'alpha': 0.92})
    ax.annotate(r'不稳定平衡点 $b$ ($\delta_b=150^\circ$)' + '\n' + r'$S_{E_q}=-1.39 < 0$',
                xy=(150, P0), xytext=(105, 1.26),
                arrowprops={'arrowstyle': '->', 'color': RED, 'lw': 1.2},
                color=RED, fontsize=8.5, fontweight='bold',
                bbox={'boxstyle': 'round,pad=0.22', 'fc': 'white', 'ec': RED, 'alpha': 0.92})
    ax.annotate('', xy=(90, Pmax), xytext=(90, P0),
                arrowprops={'arrowstyle': '<->', 'color': BLUE, 'lw': 1.6})
    ax.text(90, 0.36, r'裕度 $P_{\max}-P_0$' + '\n' + r'$K_p = 100\%$', color=BLUE, fontsize=8.4,
            fontweight='bold', ha='center',
            bbox={'boxstyle': 'round,pad=0.20', 'fc': 'white', 'ec': BLUE, 'alpha': 0.92})
    ax.text(45, 1.84, r'静态稳定区 ($S_{E_q}>0$)', color=TEAL, fontsize=9.0, ha='center', fontweight='bold')
    ax.text(135, 1.84, r'静态失稳区 ($S_{E_q}<0$)', color=RED, fontsize=9.0, ha='center', fontweight='bold')

    ax.set(xlim=(0, 180), ylim=(-1.78, 2.04),
           xticks=[0, 30, 60, 90, 120, 150, 180],
           xticklabels=['0°', '30°', '60°', '90°', '120°', '150°', '180°'],
           xlabel=r'功角 $\delta$ / 度',
           ylabel=r'功率 $P$ (pu) / $S_{E_q}$ (pu/rad)',
           title=r'单机无穷大系统功角特性与 $S_{E_q}$ 判据')
    ax.legend(loc='lower left', fontsize=8.0, framealpha=0.94)

    # Right: Measures to improve static stability + constant Eq' comparison
    ax2 = axes[1]
    # Baseline: Eq=1.28, U=1.0, Xd_sum=0.80 (Xd=0.50, XT=0.10, XL=0.20) -> Pmax = 1.60
    P_base = 1.60 * np.sin(rad)
    # Series compensation 50% on XL: Xd_sum = 0.70 -> Pmax = 1.28/0.70 = 1.829
    P_series = (1.28 / 0.70) * np.sin(rad)
    # Higher excitation / system voltage (+20% Eq*U): Pmax = 1.92
    P_excite = (1.28 * 1.2 / 0.80) * np.sin(rad)
    # Transient EMF Eq' constant (matched at operating point delta=30°, Xd'=0.20 -> Xd'_sum=0.50, Xq_sum=0.80)
    # At delta_a=30°: Id = (Eq - U cos30)/Xd_sum, Eq' = Eq - (Xd - Xd')*Id
    Xd, Xdp, Xext = 0.50, 0.20, 0.30
    Xd_s, Xdp_s = Xd + Xext, Xdp + Xext
    Id0 = (1.28 - 1.0 * math.cos(math.radians(30))) / Xd_s
    Eqp = 1.28 - (Xd - Xdp) * Id0
    P_eqp = (Eqp * 1.0 / Xdp_s) * np.sin(rad) + 0.5 * (1.0 / Xd_s - 1.0 / Xdp_s) * np.sin(2 * rad)

    ax2.plot(deg, P_base, color=BLUE, lw=2.3, label=rf'基准恒 $E_q$ ($X_{{d\Sigma}}=0.80$，$P_{{\max}}=1.60$)')
    ax2.plot(deg, P_series, color=TEAL, lw=2.1, ls='--', label=rf'线路 50% 串补 ($X_{{d\Sigma}}=0.70$，$P_{{\max}}=1.83$)')
    ax2.plot(deg, P_excite, color=ORANGE, lw=2.1, ls='-.', label=rf'提高 $E_q$ 或 $U$ (+20%，$P_{{\max}}=1.92$)')
    ax2.plot(deg, P_eqp, color=PURPLE, lw=2.3, label=rf"恒 $E_q'$ 特性 ($X'_{{d\Sigma}}=0.50$，$P_{{\max}}={P_eqp.max():.2f}$)")
    ax2.axhline(P0, color='#64748b', ls=':', lw=1.4, label=r'相同出力 $P_0 = 0.80$ pu')
    ax2.scatter([30], [P0], color=RED, s=46, zorder=6)
    idx_pk = int(np.argmax(P_eqp))
    ax2.scatter([deg[idx_pk]], [P_eqp[idx_pk]], color=PURPLE, s=46, zorder=6)
    ax2.annotate(rf"恒 $E_q'$ 峰值后移至 {deg[idx_pk]:.1f}°",
                 xy=(deg[idx_pk], P_eqp[idx_pk]), xytext=(126, 2.48),
                 arrowprops={'arrowstyle': '->', 'color': PURPLE, 'lw': 1.2},
                 color=PURPLE, fontsize=8.6, fontweight='bold')

    ax2.set(xlim=(0, 180), ylim=(0, 2.72),
            xticks=[0, 30, 60, 90, 120, 150, 180],
            xticklabels=['0°', '30°', '60°', '90°', '120°', '150°', '180°'],
            xlabel=r'功角 $\delta$ / 度',
            ylabel='电磁功率 $P_E$ / pu',
            title="提高静态稳定极限的措施与恒 $E_q'$ 拓展对比")
    ax2.legend(loc='lower center', fontsize=8.0, framealpha=0.92)

    save(fig, '自绘-t06-smib-power-angle-and-margin.png',
         "自绘 / 教学参数：Eq=1.28、U=1.0、Xd=0.50、X'd=0.20、XT+XL=0.30 pu、P0=0.80 pu；恒 Eq' 曲线含负二次谐波项并过同一运行点 a")


def t06_fig2_nonlinear_swing_phase():
    """Left: Nonlinear RK4 time responses delta(t) around points a and b.
    Right: Phase portrait (delta, Delta_omega) with separatrix & basin of attraction.
    """
    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.9))

    # Left: Time-domain curves
    ax = axes[0]
    t1, d1, w1 = simulate_smib(38.0, 0.0, D=0.0, t_end=5.0)
    t2, d2, w2 = simulate_smib(38.0, 0.0, D=12.0, t_end=5.0)
    t3, d3, w3 = simulate_smib(152.0, 0.0, D=12.0, t_end=5.0)
    t4, d4, w4 = simulate_smib(148.0, 0.0, D=12.0, t_end=5.0)

    ax.axhline(30, color=TEAL, ls=':', lw=1.2, alpha=0.8)
    ax.axhline(150, color=RED, ls=':', lw=1.2, alpha=0.8)
    ax.plot(t1, d1, color=BLUE, ls='--', lw=1.6, alpha=0.85, label=r'点 $a$ 无阻尼 ($D=0, \Delta\delta=+8^\circ$)：等幅振荡')
    ax.plot(t2, d2, color=TEAL, lw=2.3, label=r'点 $a$ 有阻尼 ($D=12, \Delta\delta=+8^\circ$)：衰减回 $30^\circ$')
    ax.plot(t3, d3, color=RED, lw=2.3, label=r'点 $b$ 正扰动 ($\Delta\delta=+2^\circ$)：单调发散失步')
    ax.plot(t4, d4, color=ORANGE, lw=2.2, label=r'点 $b$ 负扰动 ($\Delta\delta=-2^\circ$)：越过 $90^\circ$ 收敛到 $a$')

    ax.text(4.88, 43, r'$\delta_a=30^\circ$', color=TEAL, ha='right', fontsize=8.8,
            bbox={'boxstyle': 'round,pad=0.15', 'fc': 'white', 'ec': 'none', 'alpha': 0.85})
    ax.text(0.85, 155, r'$\delta_b=150^\circ$', color=RED, ha='left', fontsize=8.8)
    ax.set(xlim=(0, 5.0), ylim=(-24, 215),
           xlabel='时间 $t$ / s', ylabel=r'功角 $\delta(t)$ / 度',
           title='非线性摇摆方程时域仿真：点 $a$ 与点 $b$ 的本质差异')
    ax.legend(loc='upper right', fontsize=8.0, framealpha=0.94)

    # Right: Phase portrait (delta, Delta_omega * 100%)
    ax2 = axes[1]
    # Undamped closed orbits & separatrix from energy integral:
    # V(delta, dw) = 0.5*TJ*w0*dw^2 - (P0*delta + Pmax*cos(delta))
    Pmax, P0, TJ, w0 = 1.60, 0.80, 8.0, 2 * math.pi * 50.0
    d_grid = np.linspace(-30, 210, 400)
    dw_grid = np.linspace(-0.045, 0.045, 320)
    DD, WW = np.meshgrid(np.radians(d_grid), dw_grid)
    V = 0.5 * TJ * w0 * WW**2 - (P0 * DD + Pmax * np.cos(DD))
    V_sep = -(P0 * math.radians(150.0) + Pmax * math.cos(math.radians(150.0)))
    V_center = -(P0 * math.radians(30.0) + Pmax * math.cos(math.radians(30.0)))

    # Contour levels inside well + separatrix
    levels_in = np.linspace(V_center + 0.08, V_sep - 0.12, 4)
    ax2.contour(d_grid, dw_grid * 100, V, levels=levels_in, colors='#94a3b8', linewidths=1.0, linestyles='--')
    ax2.contour(d_grid, dw_grid * 100, V, levels=[V_sep], colors=RED, linewidths=1.8, linestyles='-')

    # Overlay damped trajectory from b'' (148°) spiraling into a (30°), and escaping from b' (152°)
    ax2.plot(d4, w4 * 100, color=ORANGE, lw=2.2, label=r'有阻尼：$b^{\prime\prime}(148^\circ)\to a(30^\circ)$')
    ax2.plot(d3, w3 * 100, color=RED, lw=2.2, ls='-.', label=r'有阻尼：$b^{\prime}(152^\circ)$ 越过分界线失步')
    ax2.scatter([30, 150], [0, 0], color=[TEAL, RED], s=58, zorder=7)
    ax2.annotate(r'中心/焦点 $a$', xy=(30, 0.12), xytext=(30, 3.65),
                 arrowprops={'arrowstyle': '->', 'color': TEAL, 'lw': 1.2},
                 color=TEAL, ha='center', fontsize=8.8, fontweight='bold',
                 bbox={'boxstyle': 'round,pad=0.18', 'fc': 'white', 'ec': TEAL, 'alpha': 0.92})
    ax2.text(150, 0.72, r'鞍点 $b$', color=RED, ha='center', fontsize=9, fontweight='bold',
             bbox={'boxstyle': 'round,pad=0.15', 'fc': 'white', 'ec': 'none', 'alpha': 0.85})
    ax2.annotate('无阻尼吸引域边界\n（分界线 separatrix）',
                 xy=(86, 2.55), xytext=(116, 3.55),
                 arrowprops={'arrowstyle': '->', 'color': RED, 'lw': 1.1},
                 color=RED, fontsize=8.4)

    ax2.axhline(0, color='#64748b', lw=0.7)
    ax2.set(xlim=(-25, 205), ylim=(-4.4, 4.4),
            xlabel=r'功角 $\delta$ / 度', ylabel=r'转速偏差 $\Delta\omega = \omega - 1$ / %',
            title='相平面轨迹：吸引域、鞍点分界线与阻尼收敛')
    ax2.legend(loc='lower left', fontsize=8.2, framealpha=0.92)

    save(fig, '自绘-t06-nonlinear-swing-phase.png',
         '自绘 / RK4 非线性仿真：Pmax=1.60、P0=0.80 pu、TJ=8 s、f0=50 Hz；点 b 负扰动因能量低于鞍点势垒而进入点 a 吸引域')


def t06_fig3_eigenvalue_locus():
    """Left: Root locus in complex lambda-plane across delta_e in [0°, 180°] and damping regimes.
    Right: Time waveforms for the 4 canonical eigenvalue patterns.
    """
    TJ, w0, Pmax = 8.0, 2 * math.pi * 50.0, 1.60
    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.9))

    # Left: Complex lambda plane
    ax = axes[0]
    ax.axvspan(-4.5, 0, color=TEAL, alpha=0.06)
    ax.axvspan(0, 9.0, color=RED, alpha=0.06)
    ax.axhline(0, color='#475569', lw=1.0)
    ax.axvline(0, color='#475569', lw=1.2)

    # Undamped locus (D=0): split strictly into imaginary (0..90 deg) and real (90..180 deg)
    degs_lt = np.linspace(0, 90, 200)
    degs_gt = np.linspace(90, 180, 200)
    imag_0 = np.sqrt(np.maximum(0.0, Pmax * np.cos(np.radians(degs_lt)) * w0 / TJ))
    real_0 = np.sqrt(np.maximum(0.0, -Pmax * np.cos(np.radians(degs_gt)) * w0 / TJ))
    ax.plot(np.zeros_like(imag_0), imag_0, color=BLUE, lw=2.2, label=r'无阻尼 $D=0$：虚轴 $\to 0 \to$ 实轴')
    ax.plot(np.zeros_like(imag_0), -imag_0, color=BLUE, lw=2.2)
    ax.plot(real_0, np.zeros_like(real_0), color=BLUE, lw=2.2)
    ax.plot(-real_0, np.zeros_like(real_0), color=BLUE, lw=2.2)

    # Positively damped locus (D=24 for visual separation: alpha = -1.5)
    D_vis = 24.0
    degs = np.linspace(0, 180, 500)
    lam1_d, lam2_d = [], []
    for dg in degs:
        S = Pmax * math.cos(math.radians(dg))
        disc = (D_vis / TJ) ** 2 - 4 * S * w0 / TJ
        r = cmath.sqrt(disc)
        lam1_d.append(0.5 * (-D_vis / TJ + r))
        lam2_d.append(0.5 * (-D_vis / TJ - r))
    lam1_d, lam2_d = np.array(lam1_d), np.array(lam2_d)
    ax.plot(lam1_d.real, lam1_d.imag, color=TEAL, lw=2.3, ls='--', label=r'正阻尼 $D>0$：左半平面 $\to$ 越过原点')
    ax.plot(lam2_d.real, lam2_d.imag, color=TEAL, lw=2.3, ls='--')

    # Mark key operating points
    Sa = Pmax * math.cos(math.radians(30))
    wn = math.sqrt(Sa * w0 / TJ)
    ax.scatter([0, 0], [wn, -wn], color=BLUE, s=46, zorder=6)
    ax.annotate(r'点 $a$ ($D=0$): $\pm j7.38$', xy=(0, wn), xytext=(1.1, 7.6),
                arrowprops={'arrowstyle': '->', 'color': BLUE, 'lw': 1.1}, color=BLUE, fontsize=8.4)

    sig_b = math.sqrt(Sa * w0 / TJ)
    ax.scatter([sig_b, -sig_b], [0, 0], color=RED, s=52, zorder=6)
    ax.annotate(r'点 $b$ ($\lambda_1=+7.38>0$)' + '\n单调发散', xy=(sig_b, 0), xytext=(4.2, -3.5),
                arrowprops={'arrowstyle': '->', 'color': RED, 'lw': 1.2}, color=RED, fontsize=8.5, fontweight='bold')

    ax.scatter([1.6, 1.6], [7.1, -7.1], color=ORANGE, marker='X', s=75, zorder=7,
               label=r'负阻尼示例 ($D<0$)：右半平面共轭根')
    ax.annotate('振荡发散\n(如高增益快励磁缺 PSS)', xy=(1.6, -7.1), xytext=(3.6, -7.8),
                arrowprops={'arrowstyle': '->', 'color': ORANGE, 'lw': 1.2}, color='#b45309', fontsize=8.3)

    ax.text(-2.6, 8.7, '稳定区 Re(λ)<0', color=TEAL, ha='center', fontsize=9, fontweight='bold')
    ax.text(5.2, 8.7, '失稳区 Re(λ)>0', color=RED, ha='center', fontsize=9, fontweight='bold')

    ax.set(xlim=(-5.0, 9.4), ylim=(-9.6, 9.8),
           xlabel=r'实部 $\operatorname{Re}(\lambda)$ / $\mathrm{s}^{-1}$',
           ylabel=r'虚部 $\operatorname{Im}(\lambda)$ / $\mathrm{rad\cdot s}^{-1}$',
           title=r'特征根轨迹：功角 $\delta_e$ 与阻尼 $D$ 对稳定性的影响')
    ax.legend(loc='upper right', bbox_to_anchor=(0.99, 0.72), fontsize=7.8, framealpha=0.94)

    # Right: Four canonical linearized response waveforms
    ax2 = axes[1]
    t = np.linspace(0, 2.5, 400)
    y_stable = 1.0 * np.exp(-1.2 * t) * np.cos(7.2 * t)
    y_undamped = 1.0 * np.cos(7.38 * t)
    y_mono = 0.25 * np.exp(1.2 * t)
    y_osc_div = 0.35 * np.exp(0.75 * t) * np.cos(7.2 * t)

    ax2.plot(t, y_stable, color=TEAL, lw=2.3, label=r'稳定衰减振荡（$\alpha<0,\beta\neq 0$）')
    ax2.plot(t, y_undamped, color=BLUE, lw=1.6, ls='--', label=r'无阻尼等幅振荡（$\alpha=0,\beta\neq 0$）')
    ax2.plot(t, y_mono, color=RED, lw=2.3, label=r'单调发散（$\lambda_1>0$ 实根，$S_{E_q}<0$）')
    ax2.plot(t, y_osc_div, color=ORANGE, lw=2.0, ls='-.', label=r'振荡发散（$\alpha>0,\beta\neq 0$，负阻尼）')
    ax2.axhline(0, color='#64748b', lw=0.7)
    ax2.set(xlim=(0, 2.5), ylim=(-2.6, 2.9),
            xlabel='时间 $t$ / s', ylabel=r'归一化功角偏移 $\Delta\delta(t)$',
            title='四类典型特征根对应的线性化小扰动响应')
    ax2.legend(loc='lower left', fontsize=8.1, framealpha=0.92)

    save(fig, '自绘-t06-eigenvalue-locus.png',
         '自绘 / 左图：Pmax=1.60 pu、TJ=8 s、ω0=100π rad/s（正阻尼示意取 D=24 使轨迹清晰分离）；右图：四类根对应的典型响应形态')


if __name__ == '__main__':
    verify_t05_example()
    t05_fig1_fault_current_comparison()
    t05_fig2_fault_phasors()
    t05_fig3_arc_impedance_effect()
    verify_t06_example()
    t06_fig1_power_angle_and_measures()
    t06_fig2_nonlinear_swing_phase()
    t06_fig3_eigenvalue_locus()
    print('All 6 self-drawn figures generated and verified successfully!')
