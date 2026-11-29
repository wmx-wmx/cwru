"""Build the single figure used on the presentation slide.

Four envelope spectra (one per health state) on a 2x2 grid, large enough to be
read at projection distance. Predicted frequencies are printed in each panel
title rather than over the data, so no annotation ever crosses a peak.

    python src/make_slide_fig.py [--out figures/slide_envelope.png]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
import cwru

# (panel title, CWRU file id, characteristic frequency key or None, colour)
PANELS = [
    ("Normal", 97, None, "#4C5A67"),
    ("Inner race, 0.007 in", 105, "BPFI", "#1F6FB2"),
    ("Outer race, 0.007 in", 130, "BPFO", "#12798A"),
    ("Ball, 0.007 in", 118, "BSF2", "#B4650F"),
]

N_SAMPLES = 32768  # 2.7 s at 12 kHz -> 0.37 Hz resolution
BG = "#F6F7F9"      # matches the slide background, so the figure has no visible box


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(C.FIG / "slide_envelope.png"))
    ap.add_argument("--load-hp", type=int, default=0)
    args = ap.parse_args()

    rpm = C.SHAFT_RPM[args.load_hp]
    ff = cwru.fault_frequencies(rpm)
    fr = ff["fr"]

    # Drawn at its final on-slide size (6.6 x 4.15 in), so the point sizes below
    # are what the audience actually sees.
    fig, axes = plt.subplots(2, 2, figsize=(6.6, 4.15), facecolor=BG)
    for ax, (name, fid, key, colour) in zip(axes.ravel(), PANELS):
        x = cwru.load_channel(C.RAW / f"{fid}.mat")[:N_SAMPLES]
        f, amp = cwru.envelope_spectrum(x, C.FS, C.ENV_BAND)
        keep = f <= 400
        ax.plot(f[keep], amp[keep], lw=0.8, color=colour)

        if key is None:
            ax.set_title(f"{name}\nno characteristic peaks; shaft line at {fr:.0f} Hz", fontsize=8.2)
        else:
            f0 = ff[key]
            label = "2\u00d7BSF" if key == "BSF2" else key
            for k in (1, 2, 3):
                if k * f0 <= 400:
                    ax.axvline(k * f0, ls="--", lw=0.9, color="#C0392B", alpha=0.75)
            pred = "  ".join(f"{k * f0:.0f}" for k in (1, 2, 3) if k * f0 <= 400)
            ax.set_title(f"{name}\n{label} = {f0:.1f} Hz  \u2192  predicted {pred} Hz", fontsize=8.2)

        ax.set_xlim(0, 400)
        ax.set_xlabel("frequency (Hz)", fontsize=7.6)
        ax.set_ylabel("envelope amplitude (g)", fontsize=7.6)
        ax.tick_params(labelsize=7.2, length=2.5, pad=1.5)
        ax.grid(alpha=0.16, lw=0.5)
        ax.set_facecolor(BG)
        for s in ("top", "right"):
            ax.spines[s].set_visible(False)
        for s in ("left", "bottom"):
            ax.spines[s].set_linewidth(0.6)

    fig.suptitle(
        f"Envelope spectra, {args.load_hp} hp  \u00b7  band-pass 2\u20135.5 kHz",
        fontsize=9.0,
    )
    fig.tight_layout(rect=(0.012, 0.012, 0.99, 0.925), w_pad=0.7, h_pad=0.6)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=300, facecolor=BG)
    print(f"written {out}")


if __name__ == "__main__":
    main()
