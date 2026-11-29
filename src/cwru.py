"""CWRU 轴承数据工具：故障特征频率、.mat 读取、切窗、特征提取。

物理约定：
  6205-2RS JEM SKF 深沟球轴承，N=9，节径 D=1.537 in，滚珠 d=0.3126 in，接触角 0°。
  所有故障频率都以轴频 fr 的倍数表示，轴频随负载变化（见 config.SHAFT_RPM）。
"""
from __future__ import annotations

import numpy as np
import scipy.io as sio
from scipy.signal import butter, filtfilt, hilbert

import config as C

_EPS = 1e-12


# ---------------------------------------------------------------- 物理层
def fault_frequencies(rpm: float, n: int = C.N_BALLS, d: float = C.D_BALL,
                      D: float = C.D_PITCH, alpha_deg: float = C.CONTACT_DEG) -> dict:
    """返回 {fr, BPFO, BPFI, FTF, BSF, BSF2}，单位 Hz。"""
    fr = rpm / 60.0
    r = (d / D) * np.cos(np.deg2rad(alpha_deg))
    return {
        "fr": fr,
        "BPFO": n / 2.0 * fr * (1.0 - r),
        "BPFI": n / 2.0 * fr * (1.0 + r),
        "FTF": fr / 2.0 * (1.0 - r),
        "BSF": D / (2.0 * d) * fr * (1.0 - r ** 2),
        "BSF2": 2.0 * (D / (2.0 * d)) * fr * (1.0 - r ** 2),  # 滚动体缺陷的冲击频率
    }


# ---------------------------------------------------------------- IO
def load_channel(path, channel: str = "DE") -> np.ndarray:
    """读取 .mat 中的驱动端(DE)振动通道。

    CWRU 的变量名形如 X097_DE_time；48k 文件里也可能只有 DE 通道。
    """
    m = sio.loadmat(str(path))
    keys = sorted(k for k in m if k.endswith(f"{channel}_time"))
    if not keys:
        names = [k for k in m if not k.startswith("__")]
        raise KeyError(f"{path}: 找不到 {channel}_time 通道，文件内变量为 {names}")
    return np.asarray(m[keys[0]], dtype=float).ravel()


def window(x: np.ndarray, win: int = C.WIN, hop: int = C.HOP) -> np.ndarray:
    """不重叠切窗，返回 (n_win, win)。"""
    if len(x) < win:
        return np.empty((0, win))
    n = (len(x) - win) // hop + 1
    idx = np.arange(win)[None, :] + hop * np.arange(n)[:, None]
    return x[idx]


# ---------------------------------------------------------------- 特征
def time_features(x: np.ndarray) -> dict:
    mean = float(x.mean())
    std = float(x.std(ddof=0))
    rms = float(np.sqrt(np.mean(x ** 2)))
    peak = float(np.max(np.abs(x)))
    absx = np.abs(x)
    mabs = float(absx.mean()) + _EPS
    sqrt_amp = float(np.mean(np.sqrt(absx)) ** 2) + _EPS
    kurt = float(np.mean((x - mean) ** 4) / (std ** 4 + _EPS))
    skew = float(np.mean((x - mean) ** 3) / (std ** 3 + _EPS))
    return {
        "t_mean": mean,
        "t_std": std,
        "t_rms": rms,
        "t_peak": peak,
        "t_skew": skew,
        "t_kurt": kurt,
        "t_crest": peak / (rms + _EPS),          # 峰值因子
        "t_shape": rms / mabs,                   # 波形因子
        "t_impulse": peak / mabs,                # 脉冲因子
        "t_clearance": peak / sqrt_amp,          # 裕度因子
    }


def spectrum(x: np.ndarray, fs: int = C.FS):
    """加 Hann 窗的单边幅值谱，返回 (f, amp)。"""
    n = len(x)
    w = np.hanning(n)
    amp = np.abs(np.fft.rfft((x - x.mean()) * w)) * 2.0 / (np.sum(w) + _EPS)
    f = np.fft.rfftfreq(n, 1.0 / fs)
    return f, amp


def spectral_features(x: np.ndarray, fs: int = C.FS) -> dict:
    f, amp = spectrum(x, fs)
    p = amp ** 2
    total = float(p.sum()) + _EPS
    centroid = float((f * p).sum() / total)
    spread = float(np.sqrt(((f - centroid) ** 2 * p).sum() / total))

    feats = {"s_centroid": centroid, "s_spread": spread}
    edges = [0, 500, 1000, 2000, 3000, 4000, 6000]
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (f >= lo) & (f < hi)
        feats[f"s_band_{lo}_{hi}"] = float(p[m].sum() / total)

    ps = p / total
    ps = ps[ps > 0]
    feats["s_entropy"] = float(-(ps * np.log2(ps)).sum() / np.log2(len(ps))) if len(ps) > 1 else 0.0
    feats["s_dom_freq"] = float(f[int(np.argmax(amp))])
    return feats


def bandpass(x: np.ndarray, band=C.ENV_BAND, fs: int = C.FS, order: int = 4) -> np.ndarray:
    nyq = fs / 2.0
    b, a = butter(order, [band[0] / nyq, band[1] / nyq], btype="band")
    return filtfilt(b, a, x)


def envelope_spectrum(x: np.ndarray, fs: int = C.FS, band=C.ENV_BAND):
    """共振解调：带通 → Hilbert 包络 → 去均值 → FFT。返回 (f, env_amp)。"""
    xf = bandpass(x, band, fs)
    env = np.abs(hilbert(xf))
    env = env - env.mean()
    n = len(env)
    w = np.hanning(n)
    amp = np.abs(np.fft.rfft(env * w)) * 2.0 / (np.sum(w) + _EPS)
    f = np.fft.rfftfreq(n, 1.0 / fs)
    return f, amp


def _band_max(f, amp, f0, pct=C.BAND_PCT) -> float:
    lo, hi = f0 * (1 - pct), f0 * (1 + pct)
    m = (f >= lo) & (f <= hi)
    return float(amp[m].max()) if m.any() else 0.0


def envelope_features(f, amp, freqs: dict, pct: float = C.BAND_PCT) -> dict:
    """在包络谱上取各特征频率 1/2/3 次谐波的幅值与信噪比。"""
    base = float(np.median(amp[f > 5])) + _EPS
    out = {}
    for name in ("BPFO", "BPFI", "BSF", "BSF2", "FTF"):
        for k in (1, 2, 3):
            a = _band_max(f, amp, freqs[name] * k, pct)
            out[f"e_{name}_h{k}"] = a
            out[f"e_{name}_h{k}_snr"] = a / base
    out["e_bpfo_bpfi_ratio"] = out["e_BPFO_h1"] / (out["e_BPFI_h1"] + _EPS)
    return out


def band_kurtosis(x: np.ndarray, fs: int = C.FS, band=C.ENV_BAND) -> float:
    """带通信号的峭度，经典的早期故障指标。"""
    xf = bandpass(x, band, fs)
    s = xf.std(ddof=0)
    return float(np.mean((xf - xf.mean()) ** 4) / (s ** 4 + _EPS))


def all_features(x: np.ndarray, freqs: dict, fs: int = C.FS) -> dict:
    out = time_features(x)
    out.update(spectral_features(x, fs))
    f, env = envelope_spectrum(x, fs)
    out.update(envelope_features(f, env, freqs))
    out["e_band_kurt"] = band_kurtosis(x, fs)
    return out
