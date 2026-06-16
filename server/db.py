import sqlite3
from pathlib import Path
from typing import Generator

DB_PATH = Path(__file__).parent / "stockport.db"


def get_conn() -> Generator[sqlite3.Connection, None, None]:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row  # 컬럼명으로 접근 가능
    conn.isolation_level = None     # autocommit — BEGIN/COMMIT 직접 관리
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.isolation_level = None

    conn.execute("BEGIN")
    try:
        # 보유 종목
        conn.execute("""
            CREATE TABLE IF NOT EXISTS holdings (
                ticker        TEXT PRIMARY KEY,
                name          TEXT NOT NULL,
                currency      TEXT NOT NULL CHECK(currency IN ('KRW', 'USD')),
                avg_price     REAL NOT NULL,
                qty           REAL NOT NULL,
                current_price REAL NOT NULL DEFAULT 0
            )
        """)

        # 거래 내역
        conn.execute("""
            CREATE TABLE IF NOT EXISTS transactions (
                id       INTEGER PRIMARY KEY AUTOINCREMENT,
                date     TEXT NOT NULL,
                ticker   TEXT NOT NULL,
                name     TEXT NOT NULL,
                side     TEXT NOT NULL CHECK(side IN ('BUY', 'SELL')),
                qty      REAL NOT NULL,
                price    REAL NOT NULL,
                currency TEXT NOT NULL CHECK(currency IN ('KRW', 'USD')),
                total    REAL NOT NULL,
                memo     TEXT NOT NULL DEFAULT ''
            )
        """)

        # 앱 설정 — 환율 등 key-value 관리
        conn.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
        """)

        # 종목 마스터 — 거래 추가 자동완성용
        conn.execute("""
            CREATE TABLE IF NOT EXISTS ticker_master (
                ticker   TEXT PRIMARY KEY,
                name     TEXT NOT NULL,
                market   TEXT NOT NULL,
                currency TEXT NOT NULL CHECK(currency IN ('KRW', 'USD'))
            )
        """)

        # 기본 환율
        conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES ('usd_krw_rate', '1334')")

        conn.execute("COMMIT")
        print(f"DB 초기화 완료: {DB_PATH}")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()
