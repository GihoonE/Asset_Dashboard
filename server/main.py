import sqlite3
from typing import Annotated, Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx

from server.db import get_conn, init_db, DB_PATH
from server.ticker_sync import latest_dir, parse_krx, parse_nasdaq, parse_other
from server.toss_client import get_prices, get_exchange_rate

app = FastAPI(title="StockPort API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

Conn = Annotated[sqlite3.Connection, Depends(get_conn)]


# ── 앱 시작 시 DB 초기화 + ticker_master 자동 로드 ──────────────────
@app.on_event("startup")
def startup():
    init_db()
    _auto_sync_tickers()


def _auto_sync_tickers():
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.isolation_level = None
    try:
        count = conn.execute("SELECT COUNT(*) FROM ticker_master").fetchone()[0]
        if count > 0:
            return
        dir_path, date = latest_dir()
        rows = parse_krx(dir_path) + parse_nasdaq(dir_path) + parse_other(dir_path)
        conn.execute("BEGIN")
        conn.executemany(
            "INSERT OR REPLACE INTO ticker_master (ticker, name, market, currency) VALUES (?, ?, ?, ?)",
            [(r["ticker"], r["name"], r["market"], r["currency"]) for r in rows],
        )
        conn.execute("COMMIT")
        print(f"[startup] ticker_master 자동 로드: {len(rows)}개 ({date})")
    except Exception as e:
        try: conn.execute("ROLLBACK")
        except: pass
        print(f"[startup] ticker_master 자동 로드 실패: {e}")
    finally:
        conn.close()


# ── Pydantic 모델 ────────────────────────────────────────────────────
class HoldingUpsert(BaseModel):
    ticker: str
    name: str
    currency: str
    avg_price: float
    qty: float
    current_price: float = 0.0

class PriceUpdate(BaseModel):
    current_price: float

class TransactionCreate(BaseModel):
    date: str
    ticker: str
    name: str
    side: str
    qty: float
    price: float
    currency: str
    total: float
    memo: str = ""

class SettingUpdate(BaseModel):
    value: str


# ── Holdings ─────────────────────────────────────────────────────────
@app.get("/api/holdings")
def get_holdings(conn: Conn):
    rate_row = conn.execute("SELECT value FROM settings WHERE key = 'usd_krw_rate'").fetchone()
    usd_krw = float(rate_row["value"]) if rate_row else 1334.0

    rows = conn.execute("SELECT * FROM holdings").fetchall()
    result = []
    for h in rows:
        h = dict(h)
        ret = ((h["current_price"] - h["avg_price"]) / h["avg_price"] * 100) if h["avg_price"] else 0
        val_raw = h["qty"] * h["current_price"]
        val_krw = val_raw * usd_krw if h["currency"] == "USD" else val_raw
        result.append({**h, "ret": ret, "valKRW": val_krw})
    return result


@app.post("/api/holdings")
def upsert_holding(body: HoldingUpsert, conn: Conn):
    conn.execute("""
        INSERT INTO holdings (ticker, name, currency, avg_price, qty, current_price)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(ticker) DO UPDATE SET
            name          = excluded.name,
            avg_price     = excluded.avg_price,
            qty           = excluded.qty,
            current_price = excluded.current_price
    """, (body.ticker, body.name, body.currency, body.avg_price, body.qty, body.current_price))
    return {"ok": True}


@app.patch("/api/holdings/{ticker}/price")
def update_price(ticker: str, body: PriceUpdate, conn: Conn):
    conn.execute("UPDATE holdings SET current_price = ? WHERE ticker = ?", (body.current_price, ticker))
    return {"ok": True}


# ── Transactions ─────────────────────────────────────────────────────
@app.get("/api/transactions")
def get_transactions(conn: Conn):
    rows = conn.execute("SELECT * FROM transactions ORDER BY date DESC, id DESC").fetchall()
    return [dict(r) for r in rows]


@app.post("/api/transactions")
def add_transaction(body: TransactionCreate, conn: Conn):
    conn.execute("BEGIN")
    try:
        # 거래 내역 삽입
        cur = conn.execute("""
            INSERT INTO transactions (date, ticker, name, side, qty, price, currency, total, memo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (body.date, body.ticker, body.name, body.side, body.qty,
              body.price, body.currency, body.total, body.memo))
        tx_id = cur.lastrowid

        # holdings 반영
        holding = conn.execute("SELECT * FROM holdings WHERE ticker = ?", (body.ticker,)).fetchone()

        if body.side == "BUY":
            if holding:
                # 분할매수 — 가중평균 단가 재계산
                new_qty = holding["qty"] + body.qty
                new_avg = (holding["avg_price"] * holding["qty"] + body.price * body.qty) / new_qty
                conn.execute(
                    "UPDATE holdings SET qty = ?, avg_price = ?, current_price = ? WHERE ticker = ?",
                    (new_qty, new_avg, body.price, body.ticker)
                )
            else:
                # 신규 진입 — current_price는 매수가로 초기화
                conn.execute("""
                    INSERT INTO holdings (ticker, name, currency, avg_price, qty, current_price)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (body.ticker, body.name, body.currency, body.price, body.qty, body.price))

        else:  # SELL
            if not holding:
                conn.execute("ROLLBACK")
                raise HTTPException(status_code=400, detail="보유하지 않은 종목입니다.")
            if holding["qty"] < body.qty:
                conn.execute("ROLLBACK")
                raise HTTPException(status_code=400, detail=f"보유 수량({holding['qty']})보다 많이 매도할 수 없습니다.")

            new_qty = holding["qty"] - body.qty
            if new_qty == 0:
                # 전량 매도 — holdings 삭제
                conn.execute("DELETE FROM holdings WHERE ticker = ?", (body.ticker,))
            else:
                # 일부 매도 — qty만 차감, avg_price 유지
                conn.execute(
                    "UPDATE holdings SET qty = ?, current_price = ? WHERE ticker = ?",
                    (new_qty, body.price, body.ticker)
                )

        conn.execute("COMMIT")
        return {"ok": True, "id": tx_id}

    except HTTPException:
        raise
    except Exception as e:
        conn.execute("ROLLBACK")
        raise HTTPException(status_code=500, detail=str(e))


# ── Settings ─────────────────────────────────────────────────────────
@app.get("/api/settings/{key}")
def get_setting(key: str, conn: Conn):
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return {"value": row["value"] if row else None}


@app.put("/api/settings/{key}")
def put_setting(key: str, body: SettingUpdate, conn: Conn):
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, body.value))
    return {"ok": True}


# ── Sync (현재가 + 환율 일괄 갱신) ───────────────────────────────────
@app.post("/api/sync")
def sync_prices(conn: Conn):
    rows = conn.execute("SELECT ticker FROM holdings").fetchall()
    symbols = [r["ticker"] for r in rows]

    if not symbols:
        return {"ok": True, "updated": 0}

    try:
        prices = get_prices(symbols)
        rate   = get_exchange_rate()
    except httpx.HTTPStatusError as e:
        status = e.response.status_code
        if status == 401:
            raise HTTPException(status_code=401, detail="Toss API 인증 실패 — API 키를 확인해주세요.")
        if status == 429:
            raise HTTPException(status_code=429, detail="Toss API 요청 한도 초과.")
        raise HTTPException(status_code=502, detail=f"Toss 서버 오류 ({status})")
    except httpx.ConnectError:
        raise HTTPException(status_code=503, detail="인터넷 연결을 확인해주세요.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"서버 오류: {e}")

    # DB 업데이트
    for ticker, price in prices.items():
        conn.execute("UPDATE holdings SET current_price = ? WHERE ticker = ?", (price, ticker))
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('usd_krw_rate', ?)",
        (str(rate),)
    )

    # 업데이트된 holdings 반환 (get_holdings 로직 재사용)
    updated = conn.execute("SELECT * FROM holdings").fetchall()
    result = []
    for h in updated:
        h = dict(h)
        ret     = ((h["current_price"] - h["avg_price"]) / h["avg_price"] * 100) if h["avg_price"] else 0
        val_raw = h["qty"] * h["current_price"]
        val_krw = val_raw * rate if h["currency"] == "USD" else val_raw
        result.append({**h, "ret": ret, "valKRW": val_krw})

    return {"ok": True, "updated": len(prices), "rate": rate, "holdings": result}


# ── Ticker Master ─────────────────────────────────────────────────────
@app.get("/api/ticker-master/search")
def search_ticker(conn: Conn, q: str = ""):
    if not q.strip():
        return []
    rows = conn.execute("""
        SELECT ticker, name, market, currency FROM ticker_master
        WHERE ticker LIKE ? OR name LIKE ?
        LIMIT 20
    """, (f"{q}%", f"%{q}%")).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/ticker-master/sync")
def sync_tickers(conn: Conn):
    try:
        dir_path, date = latest_dir()
        rows = parse_krx(dir_path) + parse_nasdaq(dir_path) + parse_other(dir_path)

        conn.execute("BEGIN")
        conn.execute("DELETE FROM ticker_master")
        conn.executemany(
            "INSERT OR REPLACE INTO ticker_master (ticker, name, market, currency) VALUES (?, ?, ?, ?)",
            [(r["ticker"], r["name"], r["market"], r["currency"]) for r in rows]
        )
        conn.execute("COMMIT")
        return {"ok": True, "date": date, "count": len(rows)}

    except Exception as e:
        conn.execute("ROLLBACK")
        raise HTTPException(status_code=500, detail=str(e))
