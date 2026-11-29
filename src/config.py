"""全局配置：路径与实验常数。"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
PROC = DATA / "processed"
FIG = ROOT / "figures"
RES = ROOT / "results"
MAP = DATA / "file_map.csv"

for _p in (RAW, PROC, FIG, RES):
    _p.mkdir(parents=True, exist_ok=True)

# --- 信号参数（12 kHz 驱动端数据）---
FS = 12000
WIN = 2048          # 每窗 2048 点 ≈ 170 ms
HOP = 2048          # 不重叠；改小会加剧同一段信号的泄漏
ENV_BAND = (2000, 5500)   # 共振解调的带通范围，必须 < Nyquist(6000)
BAND_PCT = 0.02     # 特征频率附近 ±2% 取峰值

# 6205-2RS JEM SKF 驱动端轴承几何（inch）
N_BALLS = 9
D_PITCH = 1.537
D_BALL = 0.3126
CONTACT_DEG = 0.0

# 各负载下的轴转速（rpm，取自 CWRU 官方表格的 Approx. Motor Speed）
SHAFT_RPM = {0: 1797, 1: 1772, 2: 1750, 3: 1730}

RANDOM_STATE = 42
