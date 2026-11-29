"""批量提特征：raw/*.mat → data/processed/features.csv

每个 2048 点窗口一行特征，附带 file_id / load_hp / class13 / severity_in 标签，
后续所有实验都直接读这张表。切窗不重叠，因此"窗口 → 文件"是一对多的，
做交叉验证时必须按 file_id 分组（见 exp_classify.py 的协议 B）。
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
import cwru


def build(raw_dir: Path, map_path: Path, out_path: Path) -> pd.DataFrame:
    fmap = pd.read_csv(map_path)
    rows = []
    missing, total_win = [], 0
    t0 = time.time()

    for rec in fmap.itertuples(index=False):
        path = raw_dir / f"{rec.file_id}.mat"
        if not path.exists():
            missing.append(rec.file_id)
            continue

        x = cwru.load_channel(path, "DE")
        freqs = cwru.fault_frequencies(C.SHAFT_RPM[int(rec.load_hp)])
        wins = cwru.window(x)
        if len(wins) == 0:
            print(f"  ! {path.name}: 只有 {len(x)} 点，不足一个窗，跳过")
            continue

        for i, w in enumerate(wins):
            feat = cwru.all_features(w, freqs)
            feat.update(
                file_id=int(rec.file_id),
                load_hp=int(rec.load_hp),
                fault_type=rec.fault_type,
                class13=rec.class13,
                severity_in=float(rec.severity_in),
                win_idx=i,
                n_points=len(x),
            )
            rows.append(feat)
        total_win += len(wins)
        print(f"  {path.name:>10s}  {rec.fault_type:<12s} sev={rec.severity_in:<5} "
              f"load={rec.load_hp}  {len(x):>7d} pts  {len(wins):>4d} wins")

    if missing:
        print(f"\n[警告] {len(missing)} 个文件缺失: {sorted(missing)}")
        print("       先把 README 第 1 节的下载清单补齐，否则标签会不全。")

    df = pd.DataFrame(rows)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_path, index=False)

    print(f"\n共 {len(df)} 个窗口 × {df.shape[1]} 列，耗时 {time.time() - t0:.1f}s")
    print(f"→ {out_path}")
    print("\n各类别窗口数：")
    print(df["class13"].value_counts().to_string())
    print("\n每类故障尺寸跨度：")
    print(df.groupby("fault_type")["severity_in"].agg(["min", "max", "nunique"]).to_string())
    return df


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", type=Path, default=C.RAW, help=".mat 所在目录")
    ap.add_argument("--map", type=Path, default=C.MAP, help="file_map.csv")
    ap.add_argument("--out", type=Path, default=C.PROC / "features.csv")
    a = ap.parse_args()
    build(a.raw, a.map, a.out)


if __name__ == "__main__":
    main()
