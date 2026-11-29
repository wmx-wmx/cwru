# 数据说明

**原始数据随仓库提交**：`raw/` 下 48 个 `.mat` 共 141 MB，`processed/features.csv` 也已提交，
因此 clone 之后不需要联网就能复现全部结果。

需要重新获取（文件被删、换机器、核对官方源是否变更）时：

```bash
python src/download_data.py        # 已存在的文件会自动跳过；--force 强制重下
```

完整性校验：

```bash
cd data && sha256sum -c CHECKSUMS.sha256     # Linux / macOS / Git Bash
```

## 1. 来源

| 项目 | 内容 |
|---|---|
| 数据集 | **CWRU Bearing Data Center**（Case Western Reserve University，轴承数据中心） |
| 采集对象 | 2 HP Reliance 电机 + 6205-2RS JEM SKF 深沟球轴承（驱动端 DE）、风扇端 FE |
| 采集方式 | 加速度计、12 kHz / 48 kHz 采样、0–3 HP 四档负载 |
| 官方页 | <https://engineering.case.edu/bearingdatacenter> |
| 12k 驱动端 | <https://engineering.case.edu/bearingdatacenter/12k-drive-end-bearing-fault-data> |
| 正常基线 | <https://engineering.case.edu/bearingdatacenter/normal-baseline-data> |
| 单文件 URL | `https://engineering.case.edu/sites/default/files/<file_id>.mat` |

这是旋转机械故障诊断领域使用最广的公开基准之一，好处是**故障尺寸、负载、故障位置都是受控的**，
坏处是数据量小、工况离散，泛化结论要谨慎（见报告 Discussion）。

## 2. 引用

使用本数据请引用：

- Smith, W. A., & Randall, R. B. (2015). Rolling element bearing diagnostics using the Case
  Western Reserve University data: A benchmark study. *Mechanical Systems and Signal Processing*,
  64–65, 100–131. <https://doi.org/10.1016/j.ymssp.2015.04.021>
- Randall, R. B., & Antoni, J. (2011). Rolling element bearing diagnostics—A tutorial.
  *Mechanical Systems and Signal Processing*, 25(2), 485–520.
  <https://doi.org/10.1016/j.ymssp.2010.07.017>
- 数据页本身：<https://engineering.case.edu/bearingdatacenter>

CWRU 允许数据用于研究与教学，但**不放弃版权**；本仓库的 MIT 许可只覆盖代码与文档。

## 3. 本仓库用了哪些文件（48 个）

只用 **12k 驱动端**、**外圈 6 点钟（centered）** 那一组：

| 状态 | 故障直径 | 文件号（0/1/2/3 HP） |
|---|---|---|
| 正常 | — | 97, 98, 99, 100 |
| 内圈 | 0.007" | 105, 106, 107, 108 |
| 内圈 | 0.014" | 169, 170, 171, 172 |
| 内圈 | 0.021" | 209, 210, 211, 212 |
| 内圈 | 0.028" | 3001, 3002, 3003, 3004 |
| 外圈（6 点钟） | 0.007" | 130, 131, 132, 133 |
| 外圈（6 点钟） | 0.014" | 197, 198, 199, 200 |
| 外圈（6 点钟） | 0.021" | 234, 235, 236, 237 |
| 滚动体 | 0.007" | 118, 119, 120, 121 |
| 滚动体 | 0.014" | 185, 186, 187, 188 |
| 滚动体 | 0.021" | 222, 223, 224, 225 |
| 滚动体 | 0.028" | 3005, 3006, 3007, 3008 |

**为什么是 48 而不是 52**：官方表格里外圈 0.028" 的 6/3/12 点钟三列都标 `*`
（Data not available），`3009–3012.mat` 实测返回 404。所以外圈尺寸上限是 0.021"，
回归任务里要说明这一点。

**为什么不用 3 点钟和 12 点钟**：那会把"故障位置"混进"故障类型"标签里，
分类器可能学到位置而非故障类型。

**为什么不用 48k 数据**：共振频带不同（更宽），需要另一套带通参数；
本项目的包络带通固定在 2–5.5 kHz，对应 12k 采样的 3 kHz 结构共振。

## 4. 目录内容

| 文件 | 说明 |
|---|---|
| `file_map.csv` | 数据字典：`file_id, load_hp, fault_type, severity_in, class13`（48 行） |
| `_official_labels.csv` | 从官网表格抓下来的完整标签表（64 行，含 3/12 点钟与未发布项），用于复核 |
| `CHECKSUMS.sha256` | 48 个 `.mat` 的 SHA-256，按 `sha256sum -c` 格式（派生文件不入校验） |
| `raw/` | 48 个 `.mat` 原始振动数据（141 MB，已提交） |
| `processed/features.csv` | 切窗 + 提特征的结果（3423 行 × 59 列，已提交；可用 `build_dataset.py` 重新生成） |

`raw/` 里单个文件 0.9–14.8 MB，最大的是 `99.mat`（14.79 MB，正常基线满负载、采样时间长）。
整体压缩率约 32%（zip 后 ≈45 MB），如果以后觉得仓库太肥，可以改成"只提交 zip + 首次运行时解压"。

`file_map.csv` 的 `fault_type` 取 `normal / inner_race / outer_race / ball`，
`class13` 是更细的 13 类（如 `inner_14` = 内圈 0.014"），`severity_in` 是故障直径（英寸，正常为 0）。

## 5. 校验

```bash
python src/check_data.py    # 打印每个文件的点数、通道、RMS、与理论故障频率的对照
```

正常文件比故障文件长（`97.mat` 243,938 点，`98–100.mat` 约 48 万点，故障文件约 12 万点），
所以窗口数不完全均衡（正常 828 窗 vs 其余 708–944 窗），评估时以宏 F1 为准。
