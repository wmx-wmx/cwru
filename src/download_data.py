"""一键下载 CWRU 12k 驱动端数据（48 个 .mat）。

按 data/file_map.csv 的文件号，从官方地址下载到 data/raw/：
    https://engineering.case.edu/sites/default/files/<file_id>.mat

用法：
    python src/download_data.py            # 缺什么下什么
    python src/download_data.py --force    # 全部重下

下载后自动做一次完整性检查（文件大小、能否读 DE 通道）。
"""
from __future__ import annotations

import argparse
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C

BASE = "https://engineering.case.edu/sites/default/files/{fid}.mat"
UA = {"User-Agent": "Mozilla/5.0 (compatible; cwru-course-project/1.0)"}


def fetch(fid: int, dest: Path, attempts: int = 5) -> tuple[int, str]:
    url = BASE.format(fid=fid)
    last = ""
    for i in range(attempts):
        try:
            req = Request(url, headers=UA)
            with urlopen(req, timeout=90) as r:
                data = r.read()
            if len(data) < 50_000:
                last = f"文件过小 ({len(data)} B)"
            else:
                dest.write_bytes(data)
                return fid, f"OK {len(data) / 1e6:.2f} MB"
        except HTTPError as e:
            last = f"HTTP {e.code}"
            if e.code in (404, 403):
                break
        except Exception as e:  # noqa: BLE001  含 IncompleteRead/连接重置
            last = f"网络错误 {type(e).__name__}"
        time.sleep(1.5 * (i + 1))
    return fid, last


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="已存在的文件也重下")
    ap.add_argument("--workers", type=int, default=1, help="并发数；服务器对并发敏感，默认 1")
    a = ap.parse_args()

    fmap = pd.read_csv(C.MAP)
    C.RAW.mkdir(parents=True, exist_ok=True)
    todo = [(int(r.file_id), C.RAW / f"{int(r.file_id)}.mat") for r in fmap.itertuples(index=False)]
    if not a.force:
        todo = [(f, p) for f, p in todo if not (p.exists() and p.stat().st_size > 50_000)]

    if not todo:
        print("48 个文件都已存在，无需下载。加 --force 可强制重下。")
        return

    print(f"待下载 {len(todo)} 个文件 → {C.RAW}")
    t0 = time.time()
    ok, bad = 0, []
    with ThreadPoolExecutor(max_workers=a.workers) as pool:
        for fid, msg in pool.map(lambda t: fetch(*t), todo):
            print(f"  {fid:>5d}  {msg}")
            ok += msg.startswith("OK")
            if not msg.startswith("OK"):
                bad.append((fid, msg))

    print(f"\n完成 {ok}/{len(todo)}，耗时 {time.time() - t0:.1f}s")
    if bad:
        print("失败：", bad)
        print("可重试一次；若持续失败，去网页手动下载：")
        print("https://engineering.case.edu/bearingdatacenter/12k-drive-end-bearing-fault-data")
        raise SystemExit(1)

    # 完整性检查
    import cwru

    print("\n读取检查：")
    for r in fmap.itertuples(index=False):
        p = C.RAW / f"{int(r.file_id)}.mat"
        try:
            x = cwru.load_channel(p)
            print(f"  {p.name:>9s}  {len(x):>7d} pts  {r.class13}")
        except Exception as e:                        # noqa: BLE001
            print(f"  {p.name:>9s}  [读取失败] {e}")


if __name__ == "__main__":
    main()
