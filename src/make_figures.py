"""报告 Fig.1：四种状态的波形 / 频谱 / 包络谱。

布局 4 行（正常、内圈、外圈、滚动体）× 3 列（时域波形、幅值谱、包络谱）。
包络谱一行叠加理论故障频率的 1–3 次谐波位置（竖虚线），这就是
"模型学到的峰和轴承几何对得上"的图。

同时打印一张理论故障频率表（报告 4.1 节直接引用）。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
import cwru

# 取每个状态 0 HP 下的一个文件（README 第 1 节清单）
REPRESENTATIVE = {
    "normal": (97, "—"),
    "inner_race": (105, "BPFI"),
    "outer_race": (130, "BPFO"),
    "ball": (118, "BSF2"),
}
ZH = {"normal": "Normal", "inner_race": "Inner race",
      "outer_race": "Outer race", "ball": "Ball"}


def print_freq_table() -> pd.DataFrame:
    rows = []
    for hp, rpm in C.SHAFT_RPM.items():
        f = cwru.fault_frequencies(rpm)
        rows.append({"load_hp": hp, "rpm": rpm,
                     **{k: round(v, 2) for k, v in f.items()}})
    t = pd.DataFrame(rows)
    print("理论特征频率 (Hz)：")
    print(t.to_string(index=False))
    t.to_csv(C.RES / "fault_frequencies.csv", index=False)
    return t


def fig2_from_features() -> None:
    """Fig.2：峭度与 BPFO 谐波 SNR 随故障尺寸的变化（需先跑 build_dataset.py）。"""
    fp = C.PROC / "features.csv"
    if not fp.exists():
        print(f"[跳过 Fig.2] {fp} 不存在")
        return
    df = pd.read_csv(fp)
    groups = ["inner_race", "outer_race", "ball"]
    fig, axes = plt.subplots(1, 2, figsize=(7.4, 3.0))

    for ax, (col, ylabel) in zip(axes, [("e_band_kurt", "Band kurtosis"),
                                        ("e_BPFO_h1_snr", "BPFO $h_1$ SNR")]):
        for i, g in enumerate(groups):
            d = df[df["fault_type"] == g]
            sev = sorted(d["severity_in"].unique())
            data = [d[d["severity_in"] == s][col].to_numpy() for s in sev]
            pos = np.arange(len(sev)) + i * (len(sev) + 1)
            bp = ax.boxplot(data, positions=pos, widths=0.7, showfliers=False,
                            patch_artist=True)
            for b in bp["boxes"]:
                b.set_facecolor("#4C72B0" if i == 0 else "#DD8452" if i == 1 else "#55A868")
                b.set_alpha(0.65)
            ax.set_xticks(pos)
            ax.set_xticklabels([f"{s * 1000:.0f}" for s in sev], fontsize=7)
        ax.set_yscale("log")
        ax.set_ylabel(ylabel, fontsize=9)
        ax.set_xlabel("defect size (mil)", fontsize=8)
        ax.tick_params(labelsize=7)
        ax.grid(axis="y", ls=":", lw=0.5, alpha=0.6)

    axes[0].set_title("Kurtosis grows with defect size (grouped by fault type)",
                      fontsize=9)
    fig.tight_layout()
    out = C.FIG / "fig2_severity_trend.png"
    fig.savefig(out, dpi=200)
    plt.close(fig)
    print(f"→ {out}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", type=Path, default=C.RAW)
    ap.add_argument("--clip", type=float, default=0.05, help="最长画多少秒")
    a = ap.parse_args()

    freq_table = print_freq_table()

    fig, axes = plt.subplots(4, 3, figsize=(7.4, 7.2))
    npts = int(a.clip * C.FS)

    for row, (cls, (fid, key)) in enumerate(REPRESENTATIVE.items()):
        path = a.raw / f"{fid}.mat"
        if not path.exists():
            print(f"[跳过] {path} 不存在")
            continue
        x_full = cwru.load_channel(path)
        x = x_full[:npts]
        rpm = C.SHAFT_RPM[0]
        freqs = cwru.fault_frequencies(rpm)

        # (0) 波形
        ax = axes[row, 0]
        t = np.arange(len(x)) / C.FS * 1000
        ax.plot(t, x, lw=0.4, color="#333333")
        ax.set_ylabel(f"{ZH[cls]}\naccel (g)", fontsize=8)
        if row == 0:
            ax.set_title("Waveform (ms)", fontsize=9)
        if row == 3:
            ax.set_xlabel("time (ms)", fontsize=8)
        ax.tick_params(labelsize=7)

        # (1) 幅值谱
        ax = axes[row, 1]
        f, amp = cwru.spectrum(x, C.FS)
        ax.plot(f, amp, lw=0.4, color="#4C72B0")
        ax.axvspan(*C.ENV_BAND, color="#DD8452", alpha=0.12, lw=0)
        ax.set_xlim(0, C.FS / 2)
        ax.set_ylim(bottom=0)
        if row == 0:
            ax.set_title("Amplitude spectrum", fontsize=9)
        if row == 3:
            ax.set_xlabel("freq (Hz)", fontsize=8)
        ax.tick_params(labelsize=7)

        # (2) 包络谱
        ax = axes[row, 2]
        fe, env = cwru.envelope_spectrum(x_full, C.FS)   # 包络用全长，更稳
        m = fe <= 400
        ax.plot(fe[m], env[m], lw=0.6, color="#55A868")
        ax.set_xlim(0, 400)
        ax.set_ylim(bottom=0)
        if key != "—":
            for k in (1, 2, 3):
                f0 = freqs[key] * k
                if f0 <= 400:
                    ax.axvline(f0, color="#C44E52", ls="--", lw=0.7, alpha=0.8)
            ax.text(0.02, 0.92, f"{key} = {freqs[key]:.1f} Hz (×1/2/3)",
                    transform=ax.transAxes, fontsize=7, color="#C44E52", va="top")
        else:
            ax.text(0.02, 0.92, "no characteristic peaks", transform=ax.transAxes,
                    fontsize=7, color="#666666", va="top")
        if row == 0:
            ax.set_title("Envelope spec. (2–5.5 kHz)", fontsize=8)
        if row == 3:
            ax.set_xlabel("freq (Hz)", fontsize=8)
        ax.tick_params(labelsize=7)

    fig.tight_layout()
    out = C.FIG / "fig1_wave_spectrum_envelope.png"
    fig.savefig(out, dpi=200)
    plt.close(fig)
    print(f"\n→ {out}")
    fig2_from_features()


if __name__ == "__main__":
    main()
