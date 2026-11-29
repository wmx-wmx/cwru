"""消融实验：绝对幅值特征 vs 尺度不变特征。

动机：跨负载迁移时 SVM-RBF 从 99% 崩到 38%，而随机森林几乎不掉。
怀疑根源是特征里大量"绝对幅值"（RMS、峰值、频带能量、包络谐波幅值），
它们随负载整体缩放；对距离型模型来说，测试域的数据在特征空间里整体平移，
于是决策边界失效。随机森林只关心大小顺序，所以抗缩放。

做法：把 52 维特征分成两组
  绝对幅值组：t_mean/t_std/t_rms/t_peak、各频带能量、包络谐波幅值、带峭度
  尺度不变组：峭度/偏度/峰值因子/波形因子/脉冲因子/裕度因子、谱质心/展宽/熵/主频、
              包络谐波 SNR、BPFO/BPFI 比
然后在三种特征集上各跑一遍 B2（留出文件）与 C（跨负载），看崩溃是否消失。

输出：results/ablation.csv
"""
from __future__ import annotations

import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
from exp_classify import load_features

warnings.filterwarnings("ignore")

ABS_PREFIX = ("t_mean", "t_std", "t_rms", "t_peak", "s_band_",
              "e_BPFO_h", "e_BPFI_h", "e_BSF_h", "e_BSF2_h", "e_FTF_h",
              "e_band_kurt")


def split_sets(feats: list[str]) -> dict[str, list[str]]:
    absolute = [c for c in feats if c.startswith(ABS_PREFIX)]
    scale_free = [c for c in feats if c not in absolute]
    return {"all": feats, "scale_free": scale_free, "absolute": absolute}


def models() -> dict:
    rs = C.RANDOM_STATE
    return {
        "SVM-RBF": make_pipeline(StandardScaler(), SVC(C=10, gamma="scale")),
        "RandomForest": RandomForestClassifier(n_estimators=300, min_samples_leaf=2,
                                               n_jobs=-1, random_state=rs),
    }


def run(df: pd.DataFrame, feats: list[str], tag: str) -> list[dict]:
    rows = []
    # B2：留出文件
    tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=C.RANDOM_STATE)
                  .split(df, df["fault_type"], groups=df["file_id"]))
    # C：两个方向
    cases = {
        "B2_heldfile": (df.index.isin(df.index[tr]), df.index.isin(df.index[te])),
        "C_0-1to2-3": (df["load_hp"].isin([0, 1]), df["load_hp"].isin([2, 3])),
        "C_2-3to0-1": (df["load_hp"].isin([2, 3]), df["load_hp"].isin([0, 1])),
    }
    for case, (mtr, mte) in cases.items():
        for mname, clf in models().items():
            clf.fit(df.loc[mtr, feats], df.loc[mtr, "fault_type"])
            pred = clf.predict(df.loc[mte, feats])
            y = df.loc[mte, "fault_type"]
            rows.append({"feature_set": tag, "case": case, "model": mname,
                         "accuracy": accuracy_score(y, pred),
                         "macro_f1": f1_score(y, pred, average="macro")})
            print(f"  {tag:<11s} {case:<12s} {mname:<13s} "
                  f"acc={rows[-1]['accuracy']:.4f}  macroF1={rows[-1]['macro_f1']:.4f}")
    return rows


def main() -> None:
    df, feats = load_features()
    sets = split_sets(feats)
    print(f"特征分组：all={len(sets['all'])}  scale_free={len(sets['scale_free'])}  "
          f"absolute={len(sets['absolute'])}\n")

    rows = []
    for tag, fs in sets.items():
        print(f"[{tag}]")
        rows += run(df, fs, tag)

    out = pd.DataFrame(rows)
    out.to_csv(C.RES / "ablation.csv", index=False)

    print("\n跨负载两方向上的准确率：")
    piv = out[out["case"].str.startswith("C_")].pivot_table(
        index=["feature_set", "model"], columns="case", values="accuracy")
    print(piv.to_string(float_format=lambda v: f"{v:.4f}"))
    print(f"\n→ {C.RES / 'ablation.csv'}")


if __name__ == "__main__":
    main()
