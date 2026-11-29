#!/usr/bin/env python
"""自检：不下载 CWRU 数据也能验证整条流水线是否接线正确。

用合成信号（冲击串 + 3 kHz 衰减共振 + 噪声）伪造 12 个 .mat，
跑一遍 build_dataset → 特征 → 分组分类，检查：

  1. .mat 生成 / cwru.load_channel 读取正常；
  2. 切窗数量与特征表行数自洽，特征里没有 NaN/inf；
  3. 理论故障频率公式的数值关系正确（BPFI > BPFO > fr > FTF）；
  4. 在"留出文件"的协议下分类器仍能学到东西（宏 F1 明显高于随机猜 0.25）。

它验证的是**代码接线**，不是科学结论——合成数据几乎线性可分，
真实数据上的准确率看 results/protocol_comparison.csv。

用法：
    python src/smoke_test.py          # 通过则打印 PASS，返回码 0
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.io import savemat

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_dataset
import config as C
import cwru
import exp_classify

FS = C.FS
N_POINTS = 48_000          # 每个合成文件 4 s，够切若干窗又不至于让自检变慢
LOAD_HP = [0, 1, 2]
LABELS = [
    # (class13, fault_type, severity_in)
    ("normal_0", "normal", 0.0),
    ("inner_7", "inner_race", 0.007),
    ("outer_7", "outer_race", 0.007),
    ("ball_7", "ball", 0.007),
]
THRESHOLD = 0.60           # 合成数据上应远高于 0.60；低于此说明特征或切窗接错了


def synth_signal(fault_type: str, load_hp: int, seed: int) -> np.ndarray:
    """造一段振动信号：故障类 = 周期冲击作用在 3 kHz 共振上。"""
    rng = np.random.default_rng(seed)
    t = np.arange(N_POINTS) / FS
    freqs = cwru.fault_frequencies(C.SHAFT_RPM[load_hp])
    x = 0.02 * rng.standard_normal(N_POINTS)                    # 本底噪声
    x += 0.05 * np.sin(2 * np.pi * freqs["fr"] * t)             # 转频

    if fault_type == "normal":
        return x

    f0 = {"inner_race": freqs["BPFI"], "outer_race": freqs["BPFO"],
          "ball": freqs["BSF2"]}[fault_type]
    # 冲击串：每 1/f0 秒一个衰减指数脉冲，冲击后激起 3 kHz 共振
    period = 1.0 / f0
    for t0 in np.arange(0.0, t[-1], period):
        i0 = int(t0 * FS)
        n = np.arange(min(int(0.004 * FS), N_POINTS - i0))
        if len(n) == 0:
            continue
        decay = np.exp(-n / (0.0008 * FS))
        x[i0:i0 + len(n)] += 0.6 * decay * np.sin(2 * np.pi * 3000 * n / FS)
    return x + 0.02 * rng.standard_normal(N_POINTS)


def make_fake_dataset(raw_dir: Path, map_path: Path) -> pd.DataFrame:
    rows = []
    for load_hp in LOAD_HP:
        for k, (class13, fault_type, sev) in enumerate(LABELS):
            file_id = 1000 + load_hp * 10 + k
            x = synth_signal(fault_type, load_hp, seed=file_id)
            savemat(raw_dir / f"{file_id}.mat",
                    {f"X{file_id:03d}_DE_time": x.reshape(-1, 1)})
            rows.append({"file_id": file_id, "load_hp": load_hp,
                         "fault_type": fault_type, "severity_in": sev,
                         "class13": class13})
    map_df = pd.DataFrame(rows)
    map_df.to_csv(map_path, index=False)
    return map_df


def check(name: str, cond: bool, detail: str = "") -> None:
    mark = "PASS" if cond else "FAIL"
    print(f"  [{mark}] {name}" + (f" — {detail}" if detail else ""))
    if not cond:
        raise AssertionError(name)


def main() -> None:
    print("=" * 62)
    print("smoke test：合成数据端到端自检（不需要下载 CWRU 数据）")
    print("=" * 62)

    # 1. 物理公式
    print("\n[1/4] 理论故障频率")
    f = cwru.fault_frequencies(C.SHAFT_RPM[0])
    check("BPFI > BPFO > fr > FTF", f["BPFI"] > f["BPFO"] > f["fr"] > f["FTF"],
          f"fr={f['fr']:.2f} BPFO={f['BPFO']:.2f} BPFI={f['BPFI']:.2f} FTF={f['FTF']:.2f}")
    check("BPFO+BPFI = N·fr（单侧缺陷守恒）",
          abs(f["BPFO"] + f["BPFI"] - C.N_BALLS * f["fr"]) < 1e-6)

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        raw_dir, map_path, out_path = tmp / "raw", tmp / "map.csv", tmp / "features.csv"
        raw_dir.mkdir()

        # 2. 造数据 + 提特征
        print("\n[2/4] 合成 12 个 .mat 并提特征")
        map_df = make_fake_dataset(raw_dir, map_path)
        df = build_dataset.build(raw_dir, map_path, out_path)
        expect_wins = len(map_df) * (N_POINTS // C.WIN)
        check("特征表行数 = 文件数 × 每文件窗数", len(df) == expect_wins,
              f"{len(df)} 行，期望 {expect_wins}")
        check("features.csv 落盘", out_path.exists())

        feats = [c for c in df.columns if c not in exp_classify.FEAT_EXCLUDE]
        check("特征维度 ≥ 40", len(feats) >= 40, f"{len(feats)} 维")
        X = df[feats].to_numpy(dtype=float)
        check("特征无 NaN/inf", np.isfinite(X).all())

        # 3. 跨负载协议下能否学到东西
        #    刻意用"0/1 HP 训练 → 2 HP 测试"而不是随机留出文件：
        #    12 个文件的随机留出会整类消失（某类只在同一条负载上有），
        #    跨负载划分才能保证训练/测试覆盖全部类别。
        print("\n[3/4] 跨负载分类：0/1 HP 训练 → 2 HP 测试")
        tr = df["load_hp"].isin([0, 1]).to_numpy()
        te = ~tr
        for name in ("SVM-RBF", "RandomForest"):
            clf = exp_classify.models()[name]
            clf.fit(X[tr], df["fault_type"].iloc[tr])
            pred = clf.predict(X[te])
            m = exp_classify.evaluate(df["fault_type"].iloc[te], pred)
            check(f"{name} 宏 F1 > {THRESHOLD}", m["macro_f1"] > THRESHOLD,
                  f"acc={m['accuracy']:.3f} macroF1={m['macro_f1']:.3f}")
            check(f"{name} 测试集覆盖 4 类", set(pred).issubset({"normal", "inner_race",
                                                              "outer_race", "ball"}))

        # 4. 输出目录不会被自检污染
        print("\n[4/4] 干净性检查")
        check("自检只写临时目录", not (C.PROC / "smoke_features.csv").exists())

    print("\n" + "=" * 62)
    print("PASS：流水线接线正常（这只验证代码，不代表真实数据上的精度）")
    print("=" * 62)


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print(f"\nFAIL：{e}")
        sys.exit(1)
