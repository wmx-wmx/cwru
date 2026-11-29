"""分类实验：三种评估协议 × 三种模型。

协议 A  随机划分窗口          —— 同一文件的窗口同时进训练和测试，测的是"背题"能力
协议 B  按 file_id 分组划分    —— 同工况、不同记录，现实下限
协议 C  跨负载迁移（0/1 HP → 2/3 HP，反向再来） —— 真实部署场景

输出：
  results/protocol_comparison.csv   所有 (协议, 模型) 的准确率/宏F1
  results/confusion_*.png           混淆矩阵（存 figures/）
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
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import ConfusionMatrixDisplay, accuracy_score, f1_score
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C

warnings.filterwarnings("ignore")
CLASSES = ["normal", "inner_race", "outer_race", "ball"]
FEAT_EXCLUDE = {"file_id", "load_hp", "fault_type", "class13", "severity_in",
                "win_idx", "n_points"}


def load_features(path: Path = C.PROC / "features.csv"):
    if not path.exists():
        raise SystemExit(f"{path} 不存在，先跑 python src/build_dataset.py")
    df = pd.read_csv(path)
    feats = [c for c in df.columns if c not in FEAT_EXCLUDE]
    return df, feats


def models() -> dict:
    rs = C.RANDOM_STATE
    return {
        "SVM-RBF": make_pipeline(StandardScaler(), SVC(C=10, gamma="scale", kernel="rbf")),
        "RandomForest": RandomForestClassifier(n_estimators=300, min_samples_leaf=2,
                                               n_jobs=-1, random_state=rs),
        "GradientBoosting": GradientBoostingClassifier(n_estimators=200, learning_rate=0.1,
                                                       max_depth=3, random_state=rs),
    }


def evaluate(y_true, y_pred) -> dict:
    return {
        "accuracy": accuracy_score(y_true, y_pred),
        "macro_f1": f1_score(y_true, y_pred, average="macro"),
        "weighted_f1": f1_score(y_true, y_pred, average="weighted"),
    }


def plot_cm(y_true, y_pred, title: str, out: Path) -> None:
    fig, ax = plt.subplots(figsize=(4.2, 3.8))
    ConfusionMatrixDisplay.from_predictions(
        y_true, y_pred, labels=CLASSES, display_labels=["NOR", "IR", "OR", "B"],
        normalize="true", cmap="Blues", colorbar=False, ax=ax)
    ax.set_title(title, fontsize=10)
    ax.set_xlabel("Predicted", fontsize=9)
    ax.set_ylabel("True", fontsize=9)
    fig.tight_layout()
    fig.savefig(out, dpi=200)
    plt.close(fig)


def run_protocol_a(df, feats):
    """随机划分窗口：故意泄漏。"""
    X, y = df[feats], df["fault_type"]
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, stratify=y,
                                          random_state=C.RANDOM_STATE)
    out = {}
    best_f1, best = -1.0, None
    for name, clf in models().items():
        clf.fit(Xtr, ytr)
        pred = clf.predict(Xte)
        out[name] = evaluate(yte, pred)
        if out[name]["macro_f1"] > best_f1:
            best_f1, best = out[name]["macro_f1"], (name, clf, yte, pred)
    _, clf, yte, pred = best
    plot_cm(yte, pred, "A: random window split (leaky)", C.FIG / "confusion_A.png")
    return out


def run_protocol_b1(df, feats):
    """时间块划分：同一记录内前 70% 的窗口训练、后 30% 测试。

    这是"同工况、未见时段"的诚实版本：训练和测试来自同一个文件、同一负载，
    但测试窗在时间上与训练窗完全不相邻，所以没有"相邻窗口几乎相同"的泄漏。
    """
    d = df.sort_values(["file_id", "win_idx"]).reset_index(drop=True)
    tr_mask = np.zeros(len(d), dtype=bool)
    for _, idx in d.groupby("file_id").indices.items():
        idx = np.sort(idx)
        tr_mask[idx[:int(len(idx) * 0.7)]] = True

    Xtr, Xte = d.loc[tr_mask, feats], d.loc[~tr_mask, feats]
    ytr, yte = d.loc[tr_mask, "fault_type"], d.loc[~tr_mask, "fault_type"]
    out = {}
    for name, clf in models().items():
        clf.fit(Xtr, ytr)
        pred = clf.predict(Xte)
        out[name] = evaluate(yte, pred)
        if name == "SVM-RBF":
            plot_cm(yte, pred, "B1: time block within file", C.FIG / "confusion_B1.png")
    return out


def run_protocol_b(df, feats):
    """按文件分组划分：留出的文件 = 留出的（故障尺寸 × 负载）组合。

    注意 CWRU 12k 里每个 (状态, 负载) 只有一个文件，所以"留出一个文件"
    必然同时留出它的负载 —— 这个协议比想象中的"同工况"要严。
    """
    X, y, g = df[feats], df["fault_type"], df["file_id"]
    gss = GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=C.RANDOM_STATE)
    tr, te = next(gss.split(X, y, groups=g))
    out = {}
    for name, clf in models().items():
        clf.fit(X.iloc[tr], y.iloc[tr])
        pred = clf.predict(X.iloc[te])
        out[name] = evaluate(y.iloc[te], pred)
        if name == "SVM-RBF":
            plot_cm(y.iloc[te], pred, "B2: held-out files (= held-out conditions)",
                    C.FIG / "confusion_B2.png")
    return out


def run_protocol_c(df, feats):
    """跨负载迁移：0/1 HP 训练 → 2/3 HP 测试，以及反向。"""
    out = {}
    for tag, (tr_loads, te_loads) in {
        "0-1HP->2-3HP": ([0, 1], [2, 3]),
        "2-3HP->0-1HP": ([2, 3], [0, 1]),
    }.items():
        tr = df["load_hp"].isin(tr_loads)
        te = df["load_hp"].isin(te_loads)
        for name, clf in models().items():
            clf.fit(df.loc[tr, feats], df.loc[tr, "fault_type"])
            pred = clf.predict(df.loc[te, feats])
            out[f"{name} ({tag})"] = evaluate(df.loc[te, "fault_type"], pred)
            if name == "SVM-RBF":
                plot_cm(df.loc[te, "fault_type"], pred, f"C: {tag}",
                        C.FIG / f"confusion_C_{tag.replace('->', '_to_')}.png")
    return out


def main() -> None:
    df, feats = load_features()
    print(f"{len(df)} 窗口 / {len(feats)} 维特征 / {df['file_id'].nunique()} 个文件\n")

    rows = []
    for proto, fn in (("A_random", run_protocol_a),
                      ("B1_timeblock", run_protocol_b1),
                      ("B2_heldfile", run_protocol_b),
                      ("C_crossload", run_protocol_c)):
        res = fn(df, feats)
        for key, m in res.items():
            rows.append({"protocol": proto, "model": key, **m})
        print(f"[{proto}]")
        for key, m in res.items():
            print(f"  {key:<34s} acc={m['accuracy']:.4f}  macroF1={m['macro_f1']:.4f}")

    res_df = pd.DataFrame(rows)
    res_df.to_csv(C.RES / "protocol_comparison.csv", index=False)

    pivot = res_df[res_df["protocol"].isin(["A_random", "B1_timeblock", "B2_heldfile"])].pivot(
        index="model", columns="protocol", values="accuracy")
    print("\n三种划分下的准确率（A 泄漏 / B1 同工况未见时段 / B2 留出文件=留出工况）：")
    print(pivot.to_string(float_format=lambda v: f"{v:.4f}"))
    print("\nA 与 B1 的差距 = 随机划分的泄漏；B1 与 B2 的差距 = 工况外推的代价。")
    print(f"\n→ {C.RES / 'protocol_comparison.csv'}")


if __name__ == "__main__":
    main()
