# CWRU 轴承故障诊断：包络谱特征与跨工况泛化

![Python](https://img.shields.io/badge/python-3.11%20%7C%203.13-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Dataset](https://img.shields.io/badge/dataset-CWRU%2012k%20DE-orange)
![Pipeline](https://img.shields.io/badge/pipeline-reproducible-brightgreen)

用振动加速度信号做滚动轴承故障诊断，回答两个问题：

1. **时域 / 频域 / 包络谱特征能把正常、内圈、外圈、滚动体故障分开到什么程度？**
2. **在一种负载工况上训练的模型，换到另一种工况时性能下降多少，为什么下降？**

52 维手工特征（时域 10 + 频域 10 + 包络域 32）、四种划分协议、三类模型、四个分析任务
（EDA / 分类 / 回归 / 聚类），全部在 CWRU 12 kHz 驱动端数据上跑通，结果与图已提交在仓库里。

[![CI](https://github.com/wmx-wmx/cwru/actions/workflows/ci.yml/badge.svg)](https://github.com/wmx-wmx/cwru/actions/workflows/ci.yml)

---

## 结果速览

### 同一段记录内怎么分都是满分，换记录就掉 24 个点

| 划分协议 | SVM-RBF | 随机森林 | 梯度提升 |
|---|---|---|---|
| A 随机划分窗口（同文件窗口混在一起） | 0.9990 | 1.0000 | 0.9990 |
| B1 文件内时间段（前 70% 训 / 后 30% 测） | 1.0000 | 1.0000 | 0.9990 |
| B2 留出文件（GroupShuffleSplit 70/30） | 0.7571 | 0.7768 | 0.7750 |
| C 跨负载 0-1 HP → 2-3 HP | 0.9927 | 0.9966 | 0.9283 |
| C 跨负载 2-3 HP → 0-1 HP | **0.3761** | 0.9988 | 0.9643 |

（准确率；宏 F1 与准确率相差 ≤0.006，完整数字见 `results/protocol_comparison.csv`）

**结论一：CWRU 上"随机切窗导致虚高"这个流行说法不成立。** A 和 B1 都是 99–100%，
因为同一段记录内信号平稳、相邻窗口特征几乎相同；真正的分水岭是**训练与测试是否来自同一条记录**。
又因为 CWRU 12k 里每个 (状态, 负载) 只有一条记录，**留出文件必然同时留出工况**，
所以 B2 和 C 是同一现象的两个粒度——这一点必须在报告里讲清，否则会把"工况外推"误读成"记录外推"。

### 跨工况崩塌的根因是特征尺度，不是模型容量

| 特征子集 | SVM 0-1→2-3 | SVM 2-3→0-1 | RF 0-1→2-3 | RF 2-3→0-1 |
|---|---|---|---|---|
| 全部 52 维 | 0.9927 | 0.3761 | 0.9966 | 0.9988 |
| 仅 11 维尺度不变（无量纲指标 + 谐波比值/SNR） | 0.9114 | **0.9667** | 0.9029 | 0.9594 |
| 仅 41 维绝对幅值（均值/RMS/峰值/频带能量…） | 0.9797 | **0.3610** | 0.9960 | 0.9970 |

**结论二：** 绝对幅值随负载整体缩放，标准化参数锁死在训练域，测试样本在特征空间整体平移，
RBF 核距离直接失效；随机森林只看排序，所以扛住了。去掉绝对幅值后，难的方向从 37.6% 回到 96.7%，
代价是容易的方向从 99.3% 掉到 91.1%——这个权衡本身就是可写的讨论点。

### 误差几乎全部来自一处

留出文件时正常 / 内圈 / 滚动体召回都≈1.00，**外圈只有 38% 判对，62% 被判成滚动体**（下图左），
占全部损失的 76%。物理上说得通：外圈与滚动体都是"冲击串 + 结构共振"，脱离同记录信息后包络谐波结构最接近。

| Fig.1 包络谱证据 | Fig.3 留出文件的混淆矩阵 |
|---|---|
| ![fig1](figures/fig1_wave_spectrum_envelope.png) | ![cm](figures/confusion_B2.png) |

Fig.1（0 HP）：内圈 162/324 Hz 对 BPFI 162.19/324.38；外圈 107/215 Hz 对 BPFO 107.36/214.72；
滚动体 70/141 Hz 对 BSF 70.58 / BSF2 141.17；正常只剩 ~30 Hz 轴频。峰位误差 <1%，
说明分类器抓到的是轴承几何决定的物理特征，不是数据集的伪影。

### 其余两个任务

| 任务 | 最佳结果 | 说明 |
|---|---|---|
| 故障尺寸回归（0–0.028 in） | 全样本 GB：MAE 0.00268 in、R² 0.832；仅故障样本 SVR：MAE 0.00288、R² 0.797 | MAE ≈ 半个尺寸档距（7 mil），能排序、难分档 |
| 聚类（PCA 95% → 18 维） | KMeans(k=4)：轮廓 0.328、ARI 0.412、NMI 0.546 | 轮廓在 k=8 更高（0.460）；t-SNE 上点按记录成岛 |

完整汇总见 [`results/SUMMARY.md`](results/SUMMARY.md)。

---

## 快速开始

数据**已随仓库提交**（48 个 .mat，141 MB），clone 下来就能直接跑，不需要额外下载。

```bash
git clone --depth 1 https://github.com/wmx-wmx/cwru.git && cd cwru-bearing   # 仓库约 145 MB，--depth 1 可省一半时间
pip install -r requirements.txt

python src/check_data.py      # ① 核验数据完整性（文件数、点数、通道、理论频率）
python src/smoke_test.py      # ② 30 秒：合成数据自检，验证代码接线
python run_all.py             # ③ 约 3 分钟：提特征 → 画图 → 四个实验
```

`download_data.py` 仍然保留：数据被误删、想换机器重取、或想核对官方源是否变更时用它（会跳过已存在的文件）。

只想看结果、不打算重跑？直接读 `results/*.csv`、`results/SUMMARY.md` 和 `figures/*.png`——
**这些都在仓库里**，clone 下来就能用。

原始数据完整性可以单独校验（只校验 48 个 `.mat`，`features.csv` 是派生文件）：

```bash
cd data && sha256sum -c CHECKSUMS.sha256      # Linux / macOS / Git Bash
```

`run_all.py` 支持分阶段：

```bash
python run_all.py --list                       # 列出 8 个阶段及其依赖
python run_all.py --from exp_classify          # 从分类实验开始（跳过下载和提特征）
python run_all.py --only exp_ablation exp_cluster
```

单步脚本也可以直接跑，例如 `python src/exp_classify.py`。

### 环境

开发与验证环境：Python 3.13.9 / numpy 2.3.5 / pandas 2.3.3 / scipy 1.16.3 / scikit-learn 1.7.2 /
matplotlib 3.10.6。`requirements.txt` 只约束下界，3.11+ 应该都能跑；CI 在 Ubuntu 与 Windows 上跑
3.11 和 3.13 两个版本的合成数据自检。

---

## 目录结构

```
cwru-bearing/
├─ README.md                # 本文件：结论速览 + 方法 + 图表清单
├─ run_all.py               # 一键复现（8 个阶段，带依赖顺序）
├─ requirements.txt
├─ CITATION.cff             # 引用信息
├─ LICENSE                  # MIT（只覆盖代码与文档）
├─ .github/workflows/ci.yml # 语法 + 合成数据自检
├─ data/
│  ├─ README.md             # 数据来源、许可、为什么是 48 个文件
│  ├─ CHECKSUMS.sha256      # 48 个 .mat 的 SHA-256（原始数据完整性）
│  ├─ file_map.csv          # 数据字典：file_id → 负载/故障类型/尺寸
│  ├─ _official_labels.csv  # 官网 64 行原始标签表，用于复核
│  ├─ raw/                  # 48 个 .mat 原始数据（141 MB，随仓库提交）
│  └─ processed/            # features.csv（3423 × 59，随仓库提交）
├─ src/
│  ├─ config.py             # 路径、采样率、切窗参数、轴承几何、转速
│  ├─ cwru.py               # 故障频率公式、.mat 读取、切窗、52 维特征
│  ├─ download_data.py      # 串行下载 48 个 .mat（带重试）
│  ├─ check_data.py         # 核对文件/点数/通道/RMS/理论频率
│  ├─ build_dataset.py      # 批量提特征 → features.csv
│  ├─ make_figures.py       # Fig.1 / Fig.2 / Table 2
│  ├─ exp_classify.py       # A/B1/B2/C 四协议 + 混淆矩阵
│  ├─ exp_ablation.py       # 绝对幅值 vs 尺度不变特征
│  ├─ exp_regress.py        # 故障尺寸回归
│  ├─ exp_cluster.py        # 聚类 + 轮廓系数 + t-SNE
│  └─ smoke_test.py         # 合成数据端到端自检
├─ figures/                 # 10 张图（提交）
├─ results/                 # 6 个 csv + SUMMARY.md（提交）
└─ report/outline.md        # 8 章逐节大纲 + 图表映射 + 自查清单
```

---

## 数据

CWRU（Case Western Reserve University）轴承数据中心，12 kHz **驱动端**信号，6205-2RS JEM SKF 深沟球轴承。

**48 个 .mat 文件随仓库提交**（`data/raw/`，141 MB），`data/processed/features.csv` 也在仓库里，
所以 clone 之后不需要任何下载就能复现全部结果。`src/download_data.py` 保留用于重新获取或核对官方源。

- **48 个文件**，12 个状态（正常 + 内圈/外圈/滚动体 × 0.007/0.014/0.021/0.028 in，外圈缺 0.028）× 4 档负载（0/1/2/3 HP）。
- 外圈只用 **6 点钟（centered）** 那一组，避免把"故障位置"混进"故障类型"。
- 官方表格里外圈 0.028" 三列都标 `*`（Data not available），`3009–3012.mat` 实测 404，所以是 48 而非常见的 52。
- 转频按官方 Approx. Motor Speed：1797 / 1772 / 1750 / **1730** rpm（0/1/2/3 HP）。

详见 [`data/README.md`](data/README.md)（含来源、引用、复现方式）。

---

## 方法要点

### 物理层：理论故障频率

6205-2RS JEM SKF，9 个滚动体，节径 1.537 in，滚珠直径 0.3126 in，接触角 0°：

```
BPFO = (N/2)·fr·(1 − (d/D)cosα)
BPFI = (N/2)·fr·(1 + (d/D)cosα)
FTF  = (fr/2)·(1 − (d/D)cosα)
BSF  = (D/2d)·fr·(1 − ((d/D)cosα)²)        # 滚动体缺陷的冲击频率取 2·BSF
```

0 HP 下：fr 29.95、BPFO 107.36、BPFI 162.19、FTF 11.93、BSF 70.58、2×BSF 141.17 Hz。
代码 `cwru.fault_frequencies()`，数值表由 `make_figures.py` 输出到 `results/fault_frequencies.csv`。

包络分析的做法：2–5.5 kHz 带通 → Hilbert 包络 → FFT → 在 f0 ± 2% 取峰，并用"相对背景中位数"算 SNR。

### 特征层（52 维）

| 组 | 维度 | 内容 |
|---|---|---|
| 时域 | 10 | 均值、标准差、RMS、峰值、峭度、偏度、峰值因子、波形因子、脉冲因子、裕度因子 |
| 频域 | 10 | 谱质心、谱展宽、6 个频带能量占比（0–500 … 4000–6000 Hz）、谱熵、主频 |
| 包络域 | 32 | BPFO/BPFI/BSF/BSF2/FTF 的 1–3 次谐波幅值 + 各自相对背景 SNR（5×3×2 = 30），再加 BPFO/BPFI 幅值比与频带峭度 |

切窗：2048 点（约 170 ms）、**不重叠**（`HOP = WIN`）。一个 12 万点的文件出 58 个窗，
全数据集 3423 个窗、48 个文件。

### 评估协议（四种，全部实做）

| 协议 | 怎么做 | 检验的是 |
|---|---|---|
| A 随机划分窗口 | 同一文件的窗口随机分训练/测试 | 同段数据内插（文献常见做法） |
| B1 文件内时间段 | 每个文件前 70% 窗训练、后 30% 测试 | 同工况、未见时段 |
| B2 留出文件 | `GroupShuffleSplit` 留出 30% 文件 | 记录外推（= 工况外推，见上） |
| C 跨负载迁移 | 0/1 HP ↔ 2/3 HP，两个方向 | 工况外推（部署场景） |

### 模型

- 分类：SVM-RBF（C=10，标准化）/ 随机森林（300 树，leaf=2）/ 梯度提升（200 轮，lr=0.1，depth=3）
- 回归：Ridge / SVR-RBF / 随机森林 / 梯度提升
- 聚类：标准化 → PCA(95%) → KMeans(k=4) 与 GMM，k=2..8 扫轮廓系数

---

## 报告与图表清单

**报告正文已写完**：`report/CWRU_bearing_report.docx`（可编辑）与 `report/CWRU_bearing_report.pdf`（8 页，ICML 双栏、10pt Times），由 `report/build_docx.js` 从 `figures/` 里的图自动生成（`node report/build_docx.js`，改文字后重跑即可）。正文 7 节 + 附录：Introduction、Related Work、Data、Method、Results（5.1–5.7）、Discussion、Conclusion、References（14 条，含 URL），6 张图 7 张表。占位符 `[your-account]`、`[xxxxxx]`、`[name@university.edu]` 需要替换成自己的仓库地址和学号姓名。

逐节大纲与自查清单在 [`report/outline.md`](report/outline.md)。

| 编号 | 内容 | 生成脚本 |
|---|---|---|
| Fig.1 | 四种状态的波形 / 幅值谱 / 包络谱（含谐波标注） | `make_figures.py` |
| Fig.2 | 留出文件的混淆矩阵（B2） | `exp_classify.py` |
| Fig.3 | 跨负载 2-3→0-1 HP 的混淆矩阵（SVM 崩塌） | `exp_classify.py` |
| Fig.4 | 故障尺寸回归：预测 vs 真实 | `exp_regress.py` |
| Fig.5 | t-SNE：聚类结果 vs 真实类别 | `exp_cluster.py` |
| Table 1 | 48 个文件的构成 | `data/file_map.csv` |
| Table 2 | 四档转速下的理论故障频率 | `make_figures.py` |
| Table 3 | 协议 A/B1/B2/C 的准确率与宏 F1 | `exp_classify.py` |
| Table 4 | 绝对幅值 vs 尺度不变特征消融 | `exp_ablation.py` |
| Table 5 | 包络谱峰位 vs 理论故障频率 | `make_figures.py` |
| Table 6 | 故障尺寸回归指标 | `exp_regress.py` |
| Table 7 | 聚类：轮廓系数、ARI、NMI | `exp_cluster.py` |

`figures/fig2_severity_trend.png`（峭度、BPFO-SNR 随尺寸变化）留在仓库里备用，报告正文为控页数未引用。

---

## 展示（4–5 分钟，6 张片）

**幻灯片已做好**：`report/CWRU_bearing_slides.pptx`（16:9，6 张，含逐页演讲备注与时间点）+ 同名 `.pdf`，
由 `report/build_slides.js` 生成（`node report/build_slides.js`，改字后重跑）。备注里的时间是按 4.5 分钟排的，
每页标题即该页的结论句，可以直接照着讲。

1. 标题页：Is 99% Real? — 一句话抛出"99% 测的是什么"（30 s）
2. 动机 + 包络谱大图："峰位由轴承几何决定，不是模型学出来的"（60 s）
3. 数据构成：48 记录 / 3,423 窗 / 52 维 + 文件构成表（30 s）
4. 四协议对比："A ≈ B1，99% 是同记录内插；76% 才是真水平"（60 s）
5. 崩塌与消融："尺度不变性 37.6% → 96.7%，瓶颈不是模型容量"（60 s）
6. 三条结论 + 仓库地址（30 s）

预留的问答预案（写在最后一页备注里）：为什么不用深度学习、48 而非 52、有没有在测试域调参、结论能外推到哪。

---

## 注意事项 / 已知坑

- **不要重叠切窗**：`HOP = WIN` 已设定；改小会让 A 协议的分数更虚。
- **跨工况别混负载**：协议 C 的训练/测试必须按 `load_hp` 切，不能随机。
- **48k 数据不要混进来**：共振频带不同，需要另一套带通参数（本方案只用 12k）。
- **类别不平衡**：正常类记录更长（`97.mat` 243,938 点，`98–100.mat` 约 48 万点，故障文件约 12 万点），
  窗口数偏多（正常 828 vs 708–944），指标一律以宏 F1 为准。
- **留出文件 = 留出工况**：CWRU 每个 (状态, 负载) 只有一条记录，B2 与 C 测的是同一件事的两个粒度。
- **首次运行报错**：先跑 `python src/smoke_test.py` 排除环境问题，再看 traceback。
- **仓库约 145 MB**（数据占 141 MB）：clone 慢就用 `git clone --depth 1`；如果不想把数据放进版本库，
  可以删掉 `data/raw/*.mat` 并改用 `python src/download_data.py` 复原（`.gitignore` 里留了开关注释）。

---

## 许可与致谢

- 代码与文档：MIT，见 [`LICENSE`](LICENSE)。
- 数据：CWRU Bearing Data Center，用于研究与教学，版权归 Case Western Reserve University，
  引用格式见 [`data/README.md`](data/README.md) 与 [`CITATION.cff`](CITATION.cff)。
- 理论依据：Randall & Antoni (2011) 的包络分析教程；Smith & Randall (2015) 的 CWRU 基准研究。
