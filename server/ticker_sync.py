import csv
import os
from pathlib import Path

TICKER_INFO_DIR = Path(__file__).parent / "ticker_info"

# otherlisted Exchange 코드 → 시장명
EXCHANGE_MAP = {
    "N": "NYSE",
    "A": "NYSE American",
    "P": "NYSE Arca",
    "Z": "CBOE BZX",
    "V": "IEX",
    "M": "Chicago Stock Exchange",
}


def latest_dir() -> tuple[Path, str]:
    """ticker_info/ 에서 날짜 폴더 중 가장 최신 반환"""
    entries = sorted(
        [e for e in TICKER_INFO_DIR.iterdir() if e.is_dir()],
        key=lambda e: e.name,
        reverse=True,
    )
    if not entries:
        raise FileNotFoundError("ticker_info/ 에 날짜 폴더가 없습니다.")
    return entries[0], entries[0].name


def parse_krx(dir_path: Path) -> list[dict]:
    """KRX 전종목 CSV (EUC-KR) 파싱 — 주권 + ETF만 포함. 파일명: data_*.csv"""
    csv_files = [f for f in dir_path.iterdir() if f.suffix.lower() == ".csv" and f.name.startswith("data_")]
    if not csv_files:
        raise FileNotFoundError("KRX 전종목 CSV(data_*.csv)를 찾을 수 없습니다.")

    result = []
    with open(csv_files[0], encoding="euc-kr", newline="") as f:
        reader = csv.reader(f)
        next(reader)  # 헤더 스킵
        for row in reader:
            if len(row) < 8:
                continue
            # 컬럼: 표준코드(0), 단축코드(1), 한글종목명(2), 한글약명(3), 영문명(4), 상장일(5), 시장구분(6), 증권구분(7)
            ticker   = row[1].strip()
            name     = row[2].strip()
            market   = row[6].strip()
            sec_type = row[7].strip()

            if not ticker or not name:
                continue
            if sec_type not in ("주권", "ETF"):
                continue

            result.append({"ticker": ticker, "name": name, "market": market or "KRX", "currency": "KRW"})

    return result


def parse_krx_etf(dir_path: Path) -> list[dict]:
    """KRX ETF 전용 CSV (EUC-KR) 파싱. 파일명: ETF_*.csv
    컬럼: 표준코드(0), 단축코드(1), 한글종목명(2), 한글약명(3), 영문명(4), 상장일(5), ..."""
    csv_files = [f for f in dir_path.iterdir() if f.suffix.lower() == ".csv" and f.name.startswith("etf_")]
    if not csv_files:
        return []

    result = []
    with open(csv_files[0], encoding="euc-kr", newline="") as f:
        reader = csv.reader(f)
        next(reader)  # 헤더 스킵
        for row in reader:
            if len(row) < 3:
                continue
            ticker = row[1].strip()
            name   = row[2].strip()
            if not ticker or not name:
                continue
            result.append({"ticker": ticker, "name": name, "market": "KRX", "currency": "KRW"})

    return result


def parse_nasdaq(dir_path: Path) -> list[dict]:
    """nasdaqlisted.txt (파이프 구분) 파싱"""
    path = dir_path / "nasdaqlisted.txt"
    result = []
    with open(path, encoding="utf-8") as f:
        reader = csv.reader(f, delimiter="|")
        next(reader)  # 헤더 스킵
        for row in reader:
            if len(row) < 4:
                continue
            ticker     = row[0].strip()
            name       = row[1].strip()
            test_issue = row[3].strip()
            if not ticker or not name or ticker.startswith("File Creation"):
                continue
            if test_issue == "Y":
                continue
            result.append({"ticker": ticker, "name": name, "market": "NASDAQ", "currency": "USD"})

    return result


def parse_other(dir_path: Path) -> list[dict]:
    """otherlisted.txt (파이프 구분) 파싱"""
    path = dir_path / "otherlisted.txt"
    result = []
    with open(path, encoding="utf-8") as f:
        reader = csv.reader(f, delimiter="|")
        next(reader)  # 헤더 스킵
        for row in reader:
            if len(row) < 7:
                continue
            ticker     = row[0].strip()
            name       = row[1].strip()
            exchange   = row[2].strip()
            test_issue = row[6].strip()
            if not ticker or not name or ticker.startswith("File Creation"):
                continue
            if test_issue == "Y":
                continue
            market = EXCHANGE_MAP.get(exchange, exchange)
            result.append({"ticker": ticker, "name": name, "market": market, "currency": "USD"})

    return result
