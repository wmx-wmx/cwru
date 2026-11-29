"""聚类实验：不用标签，看特征空间里四个状态是否自然分开。

流程：标准化 → PCA（保留 95% 方差）→ KMeans(k=4) / GMM(k=4)
评价：轮廓系数（无监督）、ARI / NMI（对照真实 fault_type，仅用于评价）
可视化：t-SNE 两幅图，左=真实标签，右=聚类标签

注意：聚类是在"全部窗口"上做的，窗口来自同一文件且高度相关，
所以轮廓系数会偏高；这个实验的意义不是刷分，而是回答
"包络谱特征本身是否已经把四类状态排成了四个团"。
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
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.metrics import (adjusted_rand_score, normalized_mutual_info_score,
                             silhouette_score)
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C
from exp_classify import load_features

warnings.filterwarnings("ignore")
CLASSES = ["normal", "inner_race", "outer_race", "ball"]
COLORS = {"normal": "#4C72B0", "inner_race": "#DD8452",
          "outer_race": "#55A868", "ball": "#C44E52"}


def main() -> None:
    df, feats = load_features()
    X = StandardScaler().fit_transform(df[feats].to_numpy(float))

    pca = PCA(n_components=0.95, random_state=C.RANDOM_STATE).fit(X)
    Z = pca.transform(X)
    print(f"PCA: {X.shape[1]} → {Z.shape[1]} 维，累计解释方差 {pca.explained_variance_ratio_.sum():.3f}")

    # --- 选 k：轮廓系数 + 肘部 ---
    ks = list(range(2, 9))
    sweep = []
    for k in ks:
        km = KMeans(n_clusters=k, n_init=10, random_state=C.RANDOM_STATE).fit(Z)
        s = silhouette_score(Z, km.labels_, sample_size=min(3000, len(Z)),
                             random_state=C.RANDOM_STATE)
        sweep.append({"k": k, "silhouette": s, "inertia": km.inertia_})
        print(f"  k={k}  silhouette={s:.4f}  inertia={km.inertia_:.0f}")
    pd.DataFrame(sweep).to_csv(C.RES / "cluster_k_sweep.csv", index=False)

    # --- 正式两个模型，k=4 ---
    y_true = df["fault_type"].to_numpy()
    results, labels = [], {}
    for name, model in {
        "KMeans": KMeans(n_clusters=4, n_init=10, random_state=C.RANDOM_STATE),
        "GMM": GaussianMixture(n_components=4, covariance_type="full",
                               random_state=C.RANDOM_STATE),
    }.items():
        lab = model.fit(Z).labels_ if name == "KMeans" else model.fit(Z).predict(Z)
        labels[name] = lab
        results.append({
            "model": name,
            "silhouette": silhouette_score(Z, lab, sample_size=min(3000, len(Z)),
                                           random_state=C.RANDOM_STATE),
            "ARI": adjusted_rand_score(y_true, lab),
            "NMI": normalized_mutual_info_score(y_true, lab),
        })
        print(f"\n{name}: silhouette={results[-1]['silhouette']:.4f}  "
              f"ARI={results[-1]['ARI']:.4f}  NMI={results[-1]['NMI']:.4f}")
        print(pd.crosstab(df["fault_type"], lab, rownames=["true"], colnames=["cluster"]).to_string())

    pd.DataFrame(results).to_csv(C.RES / "clustering.csv", index=False)

    # --- t-SNE 两幅图 ---
    idx = np.random.RandomState(C.RANDOM_STATE).choice(len(Z), min(4000, len(Z)), replace=False)
    emb = TSNE(n_components=2, perplexity=30, init="pca", random_state=C.RANDOM_STATE).fit_transform(Z[idx])

    fig, axes = plt.subplots(1, 2, figsize=(7.6, 3.6))
    for ax, (title, lab) in zip(axes, [("Ground truth", y_true[idx]),
                                       ("KMeans clusters", labels["KMeans"][idx])]):
        for c in (CLASSES if title == "Ground truth" else sorted(set(lab))):
            m = lab == c
            ax.scatter(emb[m, 0], emb[m, 1], s=4, alpha=0.6, edgecolors="none",
                       label=str(c) if title == "Ground truth" else f"c{c}",
                       c=COLORS.get(str(c)) if title == "Ground truth" else None)
        ax.set_title(title, fontsize=10)
        ax.set_xticks([])
        ax.set_yticks([])
        ax.legend(fontsize=7, markerscale=2, frameon=False, loc="best")
    fig.tight_layout()
    fig.savefig(C.FIG / "tsne.png", dpi=200)
    plt.close(fig)
    print(f"\n→ {C.FIG / 'tsne.png'}\n→ {C.RES / 'clustering.csv'}")


if __name__ == "__main__":
    main()
