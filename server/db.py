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

        # 증권 계좌
        conn.execute("""
            CREATE TABLE IF NOT EXISTS accounts (
                id   INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                sort_order INTEGER NOT NULL DEFAULT 0
            )
        """)
        try:
            conn.execute("ALTER TABLE accounts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass

        # 계좌 입출금 내역
        conn.execute("""
            CREATE TABLE IF NOT EXISTS account_flows (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id INTEGER NOT NULL REFERENCES accounts(id),
                type       TEXT NOT NULL CHECK(type IN ('DEPOSIT', 'WITHDRAW')),
                amount     REAL NOT NULL,
                currency   TEXT NOT NULL CHECK(currency IN ('KRW', 'USD')),
                date       TEXT NOT NULL,
                memo       TEXT NOT NULL DEFAULT ''
            )
        """)

        # 계좌 내 환전 내역
        conn.execute("""
            CREATE TABLE IF NOT EXISTS account_exchanges (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id    INTEGER NOT NULL REFERENCES accounts(id),
                from_amount   REAL NOT NULL,
                from_currency TEXT NOT NULL CHECK(from_currency IN ('KRW', 'USD')),
                to_amount     REAL NOT NULL,
                to_currency   TEXT NOT NULL CHECK(to_currency IN ('KRW', 'USD')),
                rate          REAL NOT NULL,
                date          TEXT NOT NULL,
                memo          TEXT NOT NULL DEFAULT ''
            )
        """)

        # 기존 transactions에 account_id 컬럼 추가 (기존 DB 호환)
        try:
            conn.execute("ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts(id)")
        except Exception:
            pass  # 이미 존재하는 경우 무시

        # created_at 추가 — 같은 날짜의 flow/exchange 간 실제 입력 순서 보존
        for alter_sql in [
            "ALTER TABLE account_flows ADD COLUMN created_at TEXT",
            "ALTER TABLE account_exchanges ADD COLUMN created_at TEXT",
        ]:
            try:
                conn.execute(alter_sql)
            except Exception:
                pass  # 이미 존재하는 경우 무시
        # 기존 행 백필: exchange는 flow보다 1초 늦은 것으로 처리 (같은 날짜 충돌 방지)
        conn.execute("UPDATE account_flows SET created_at = date || ' 00:00:00' WHERE created_at IS NULL")
        conn.execute("UPDATE account_exchanges SET created_at = date || ' 00:00:01' WHERE created_at IS NULL")

        # 가계부 자산 계좌 (현금, 예적금)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS budget_accounts (
                id   INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                type TEXT NOT NULL CHECK(type IN ('CASH', 'SAVINGS')),
                maturity_date TEXT,
                sort_order INTEGER NOT NULL DEFAULT 0
            )
        """)

        # 기존 DB 호환: 예적금 만기일 컬럼 추가
        try:
            conn.execute("ALTER TABLE budget_accounts ADD COLUMN maturity_date TEXT")
        except Exception:
            pass  # 이미 존재하는 경우 무시
        try:
            conn.execute("ALTER TABLE budget_accounts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass

        # 가계부 지출·수입 내역
        conn.execute("""
            CREATE TABLE IF NOT EXISTS budget_entries (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                date        TEXT NOT NULL,
                type        TEXT NOT NULL CHECK(type IN ('INCOME', 'EXPENSE')),
                amount      REAL NOT NULL,
                category    TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                created_at  TEXT
            )
        """)

        # 가계부 입출금 내역
        conn.execute("""
            CREATE TABLE IF NOT EXISTS budget_flows (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id INTEGER NOT NULL REFERENCES budget_accounts(id),
                type       TEXT NOT NULL CHECK(type IN ('DEPOSIT', 'WITHDRAW')),
                amount     REAL NOT NULL,
                date       TEXT NOT NULL,
                memo       TEXT NOT NULL DEFAULT '',
                created_at TEXT
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS asset_transfers (
                id               INTEGER PRIMARY KEY AUTOINCREMENT,
                from_kind        TEXT NOT NULL CHECK(from_kind IN ('INVEST', 'BUDGET')),
                from_account_id  INTEGER NOT NULL,
                to_kind          TEXT NOT NULL CHECK(to_kind IN ('INVEST', 'BUDGET')),
                to_account_id    INTEGER NOT NULL,
                amount           REAL NOT NULL CHECK(amount > 0),
                date             TEXT NOT NULL,
                memo             TEXT NOT NULL DEFAULT '',
                created_at       TEXT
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
