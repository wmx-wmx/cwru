#!/usr/bin/env python
"""一键复现：按依赖顺序跑完整条流水线。

    python run_all.py                 # 全流程（已下载的文件会跳过）
    python run_all.py --from exp_classify
    python run_all.py --only exp_ablation exp_cluster
    python run_all.py --list

每个阶段都是一个独立脚本，也可以单独跑；这里的价值只有一个：
把"该按什么顺序跑、谁依赖谁"固化下来，免得漏跑或顺序搞反。
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

# (阶段名, 脚本, 额外参数, 说明)
STAGES = [
    ("download",    "download_data.py", [],                       "下载 48 个 .mat 到 data/raw"),
    ("check_data",  "check_data.py",    [],                       "核对文件/点数/通道"),
    ("build_dataset", "build_dataset.py", ["--raw", "data/raw"],  "切窗 + 52 维特征 → features.csv"),
    ("make_figures", "make_figures.py", ["--raw", "data/raw"],    "Fig.1 / Fig.2 / Table 2"),
    ("exp_classify", "exp_classify.py", [],                       "A/B1/B2/C 四协议 + 混淆矩阵"),
    ("exp_ablation", "exp_ablation.py", [],                       "绝对幅值 vs 尺度不变特征"),
    ("exp_regress", "exp_regress.py",   [],                       "故障尺寸回归"),
    ("exp_cluster", "exp_cluster.py",   [],                       "聚类 + ARI/NMI + t-SNE"),
]


def run_stage(name: str, script: str, extra: list[str], desc: str) -> None:
    cmd = [sys.executable, str(SRC / script), *extra]
    print(f"\n{'=' * 62}\n[{name}] {desc}\n$ {' '.join(cmd)}\n{'=' * 62}", flush=True)
    t0 = time.time()
    proc = subprocess.run(cmd, cwd=ROOT)
    if proc.returncode != 0:
        raise SystemExit(f"\n阶段 {name} 失败（退出码 {proc.returncode}），后续阶段不再执行。")
    print(f"[{name}] 完成，用时 {time.time() - t0:.1f}s", flush=True)


def main() -> None:
    names = [s[0] for s in STAGES]
    ap = argparse.ArgumentParser(description="CWRU 轴承诊断全流程复现")
    ap.add_argument("--from", dest="start", choices=names, help="从某个阶段开始（含）")
    ap.add_argument("--only", nargs="+", choices=names, help="只跑指定阶段")
    ap.add_argument("--list", action="store_true", help="列出所有阶段")
    args = ap.parse_args()

    if args.list:
        for i, (name, script, _, desc) in enumerate(STAGES, 1):
            print(f"{i}. {name:<14s} src/{script:<18s} {desc}")
        return

    todo = STAGES
    if args.only:
        want = set(args.only)
        todo = [s for s in STAGES if s[0] in want]
        # 保持依赖顺序，而不是命令行给出的顺序
    elif args.start:
        todo = STAGES[names.index(args.start):]

    t0 = time.time()
    for stage in todo:
        run_stage(*stage)
    print(f"\n全部完成，总用时 {time.time() - t0:.1f}s")
    print("结果：results/*.csv、results/SUMMARY.md；图：figures/*.png")


if __name__ == "__main__":
    main()
