"""回归实验：由振动特征预测故障尺寸（0–0.028 in 连续值）。

标签来自 file_map.csv：正常文件 = 0，其余 = 内/外/滚动体故障的直径。
这个任务比分类难得多，因为 0.007 与 0.014 的差别在包络谱上只是幅值变化，
而且故障类型本身在变化（内圈 0.021 vs 外圈 0.007），所以必须做两件事：

  1. 只在"有故障的样本"内部做一次（去掉正常样本）——纯尺寸估计
  2. 全样本再做一次 —— 混入"有没有故障"，R² 会很漂亮但不能说明精细尺寸分辨

两种都按 file_id 分组划分，避免同文件泄漏。
"""
from __future__ import annotations

import sys
import warnings
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
from exp_classify import FEAT_EXCLUDE, load_features

warnings.filterwarnings("ignore")


def models() -> dict:
    rs = C.RANDOM_STATE
    return {
        "Ridge": make_pipeline(StandardScaler(), Ridge(alpha=1.0)),
        "SVR-RBF": make_pipeline(StandardScaler(), SVR(C=10, gamma="scale", epsilon=0.002)),
        "RandomForest": RandomForestRegressor(n_estimators=300, min_samples_leaf=2,
                                              n_jobs=-1, random_state=rs),
        "GradientBoosting": GradientBoostingRegressor(n_estimators=300, learning_rate=0.05,
                                                      max_depth=3, random_state=rs),
    }


def split(df: pd.DataFrame, test_size=0.3):
    gss = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=C.RANDOM_STATE)
    tr, te = next(gss.split(df, df["severity_in"], groups=df["file_id"]))
    return df.iloc[tr], df.iloc[te]


def run(df: pd.DataFrame, feats, tag: str) -> pd.DataFrame:
    tr, te = split(df)
    rows, best = [], None
    for name, reg in models().items():
        reg.fit(tr[feats], tr["severity_in"])
        pred = np.clip(reg.predict(te[feats]), 0.0, 0.028)
        m = {
            "subset": tag,
            "model": name,
            "MAE": mean_absolute_error(te["severity_in"], pred),
            "RMSE": float(np.sqrt(mean_squared_error(te["severity_in"], pred))),
            "R2": r2_score(te["severity_in"], pred),
        }
        rows.append(m)
        if best is None or m["MAE"] < best[0]:
            best = (m["MAE"], name, te["severity_in"].to_numpy(), pred)
        print(f"  [{tag}] {name:<18s} MAE={m['MAE']:.5f}  RMSE={m['RMSE']:.5f}  R2={m['R2']:.3f}")

    _, name, y_true, y_pred = best
    fig, ax = plt.subplots(figsize=(4.0, 3.6))
    ax.scatter(y_true * 1000, y_pred * 1000, s=6, alpha=0.35, edgecolors="none")
    lim = [0, 30]
    ax.plot(lim, lim, "k--", lw=0.8, label="y = x")
    ax.set_xlim(lim)
    ax.set_ylim(lim)
    ax.set_xlabel("True defect size (mil)", fontsize=9)
    ax.set_ylabel("Predicted (mil)", fontsize=9)
    ax.set_title(f"Defect-size regression — {name} ({tag})", fontsize=10)
    ax.legend(fontsize=8, frameon=False)
    fig.tight_layout()
    out = C.FIG / f"regress_{tag.lower().replace(' ', '_')}.png"
    fig.savefig(out, dpi=200)
    plt.close(fig)
    print(f"  → {out}")
    return pd.DataFrame(rows)


def main() -> None:
    df, feats = load_features()
    print("=== 全样本（正常=0 也参与）===")
    a = run(df, feats, "all")
    print("\n=== 仅故障样本（0.007–0.028 in）===")
    b = run(df[df["severity_in"] > 0], feats, "faulty")

    out = pd.concat([a, b], ignore_index=True)
    out.to_csv(C.RES / "regression.csv", index=False)
    print(f"\n→ {C.RES / 'regression.csv'}")


if __name__ == "__main__":
    main()
