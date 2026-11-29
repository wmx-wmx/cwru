"""下载完数据先跑这个：核对文件是否齐全、通道是否读对、采样点数是否正常。

检查项：
  1. file_map.csv 里的 52 个文件是否都在 data/raw/
  2. 每个文件能否读出 DE 通道，点数是否落在 12kHz 数据的常见范围
  3. 各文件幅值量级是否一致（某个文件量级差一个数量级 → 单位或通道错了）
  4. 打印 0 HP 下的理论故障频率，方便和包络谱对峰

不改任何文件，只打印报告。
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
import cwru


def main() -> None:
    fmap = pd.read_csv(C.MAP)
    present, missing, rows = 0, [], []

    for rec in fmap.itertuples(index=False):
        path = C.RAW / f"{rec.file_id}.mat"
        if not path.exists():
            missing.append(int(rec.file_id))
            continue
        try:
            x = cwru.load_channel(path)
        except Exception as e:                      # noqa: BLE001
            print(f"  [读取失败] {path.name}: {e}")
            continue
        present += 1
        rows.append({
            "file_id": int(rec.file_id),
            "class13": rec.class13,
            "load_hp": int(rec.load_hp),
            "n_points": len(x),
            "rms": float(np.sqrt(np.mean(x ** 2))),
            "peak": float(np.max(np.abs(x))),
        })

    print(f"文件：{present}/{len(fmap)} 已就位")
    if missing:
        print(f"缺失 {len(missing)} 个：{missing}")
        print("对照 README 第 1 节的表补齐；外圈只用 6 点钟位置的 130-133/197-200/234-237/3009-3012。")

    if not rows:
        raise SystemExit("没有可用文件，先下载数据。")

    df = pd.DataFrame(rows)
    print("\n点数分布：")
    print(df["n_points"].describe().to_string())
    if (df["n_points"] > 500_000).any():
        bad = df.loc[df["n_points"] > 500_000, "file_id"].tolist()
        print(f"[注意] {bad} 点数偏大，可能是 48k 数据；本方案按 12k 配置，需换目录或改 FS。")

    print("\nRMS 量级（按类别）：")
    print(df.groupby("class13")["rms"].agg(["min", "median", "max"]).to_string(
        float_format=lambda v: f"{v:.4f}"))

    rms_med = df["rms"].median()
    odd = df[(df["rms"] > 10 * rms_med) | (df["rms"] < rms_med / 10)]
    if len(odd):
        print(f"\n[注意] 这些文件幅值量级异常，检查是否读错通道：\n{odd.to_string(index=False)}")

    print("\n0 HP 下的理论故障频率 (Hz)：")
    f = cwru.fault_frequencies(C.SHAFT_RPM[0])
    for k, v in f.items():
        print(f"  {k:<5s} {v:8.2f}")

    print("\n全部通过后执行：python src/build_dataset.py --raw data/raw")


if __name__ == "__main__":
    main()
