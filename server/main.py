import sqlite3
from typing import Annotated, Optional
from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx

from server.db import get_conn, init_db, DB_PATH
from server.ticker_sync import latest_dir, parse_krx, parse_krx_etf, parse_nasdaq, parse_other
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
        rows = parse_krx(dir_path) + parse_krx_etf(dir_path) + parse_nasdaq(dir_path) + parse_other(dir_path)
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
    account_id: Optional[int] = None

class TransactionUpdate(BaseModel):
    date: str
    ticker: str
    name: str
    side: str
    qty: float
    price: float
    currency: str
    total: float
    memo: str = ""
    account_id: Optional[int] = None

class SettingUpdate(BaseModel):
    value: str

class AccountCreate(BaseModel):
    name: str

class AccountFlowCreate(BaseModel):
    type: str
    amount: float
    currency: str
    date: str
    memo: str = ""

class AccountExchangeCreate(BaseModel):
    from_amount: float
    from_currency: str
    to_amount: float
    to_currency: str
    rate: float
    date: str
    memo: str = ""

class AccountFlowUpdate(BaseModel):
    type: str
    amount: float
    currency: str
    date: str
    memo: str = ""

class AccountExchangeUpdate(BaseModel):
    from_amount: float
    from_currency: str
    to_amount: float
    to_currency: str
    rate: float
    date: str
    memo: str = ""


def _recompute_holdings(conn):
    """거래 내역 전체를 재생하여 holdings 재계산. 실시간 current_price는 보존."""
    prices = {r["ticker"]: r["current_price"] for r in conn.execute("SELECT ticker, current_price FROM holdings").fetchall()}
    conn.execute("DELETE FROM holdings")
    h = {}
    for tx in conn.execute("SELECT * FROM transactions ORDER BY date ASC, id ASC").fetchall():
        t, side, qty, price, name, currency = tx["ticker"], tx["side"], tx["qty"], tx["price"], tx["name"], tx["currency"]
        if side == "BUY":
            if t in h:
                nq = h[t]["qty"] + qty
                h[t]["avg_price"] = (h[t]["avg_price"] * h[t]["qty"] + price * qty) / nq
                h[t]["qty"] = nq
            else:
                h[t] = {"name": name, "currency": currency, "qty": qty, "avg_price": price}
        else:
            held = h.get(t, {}).get("qty", 0)
            if held < qty:
                raise HTTPException(status_code=400, detail=f"{t} 매도 수량({qty})이 보유 수량({held})을 초과합니다.")
            h[t]["qty"] = held - qty
            if h[t]["qty"] == 0:
                del h[t]
    for ticker, data in h.items():
        conn.execute(
            "INSERT INTO holdings (ticker, name, currency, avg_price, qty, current_price) VALUES (?, ?, ?, ?, ?, ?)",
            (ticker, data["name"], data["currency"], data["avg_price"], data["qty"], prices.get(ticker, data["avg_price"]))
        )


def _compute_cash_balance(conn, account_id: int, exclude_exchange_id: Optional[int] = None):
    """계좌의 현재 원화·달러 현금 잔액을 반환. exclude_exchange_id 환전은 계산에서 제외."""
    flows = conn.execute(
        "SELECT type, amount, currency FROM account_flows WHERE account_id = ?", (account_id,)
    ).fetchall()
    krw = usd = 0.0
    for f in flows:
        sign = 1 if f["type"] == "DEPOSIT" else -1
        if f["currency"] == "KRW": krw += sign * f["amount"]
        else: usd += sign * f["amount"]

    exchanges = conn.execute(
        "SELECT id, from_amount, from_currency, to_amount, to_currency FROM account_exchanges WHERE account_id = ?",
        (account_id,)
    ).fetchall()
    for ex in exchanges:
        if exclude_exchange_id and ex["id"] == exclude_exchange_id:
            continue
        if ex["from_currency"] == "KRW":
            krw -= ex["from_amount"]; usd += ex["to_amount"]
        else:
            usd -= ex["from_amount"]; krw += ex["to_amount"]

    txs = conn.execute(
        "SELECT side, total, currency FROM transactions WHERE account_id = ?", (account_id,)
    ).fetchall()
    for tx in txs:
        sign = -1 if tx["side"] == "BUY" else 1
        if tx["currency"] == "KRW": krw += sign * tx["total"]
        else: usd += sign * tx["total"]

    return krw, usd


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


@app.patch("/api/transactions/{tx_id}")
def update_transaction(tx_id: int, body: TransactionUpdate, conn: Conn):
    tx = conn.execute("SELECT id FROM transactions WHERE id = ?", (tx_id,)).fetchone()
    if not tx:
        raise HTTPException(status_code=404, detail="거래 내역을 찾을 수 없습니다.")
    conn.execute("BEGIN")
    try:
        conn.execute(
            "UPDATE transactions SET date=?, ticker=?, name=?, side=?, qty=?, price=?, currency=?, total=?, memo=?, account_id=? WHERE id=?",
            (body.date, body.ticker, body.name, body.side, body.qty, body.price, body.currency, body.total, body.memo, body.account_id, tx_id)
        )
        _recompute_holdings(conn)
        conn.execute("COMMIT")
    except HTTPException:
        conn.execute("ROLLBACK")
        raise
    except Exception as e:
        conn.execute("ROLLBACK")
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}


@app.post("/api/transactions")
def add_transaction(body: TransactionCreate, conn: Conn):
    conn.execute("BEGIN")
    try:
        # 거래 내역 삽입
        cur = conn.execute("""
            INSERT INTO transactions (date, ticker, name, side, qty, price, currency, total, memo, account_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (body.date, body.ticker, body.name, body.side, body.qty,
              body.price, body.currency, body.total, body.memo, body.account_id))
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
def _save_sync_to_db(prices: dict, rate: float):
    """현재가·환율을 백그라운드에서 DB에 저장 (응답 반환 후 실행)"""
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.isolation_level = None
    try:
        for ticker, price in prices.items():
            conn.execute("UPDATE holdings SET current_price = ? WHERE ticker = ?", (price, ticker))
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('usd_krw_rate', ?)",
            (str(rate),)
        )
    finally:
        conn.close()


@app.post("/api/sync")
def sync_prices(background_tasks: BackgroundTasks, conn: Conn):
    rows = conn.execute("SELECT * FROM holdings").fetchall()
    if not rows:
        return {"ok": True, "updated": 0}

    symbols = [r["ticker"] for r in rows]

    try:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_prices = pool.submit(get_prices, symbols)
            f_rate   = pool.submit(get_exchange_rate)
            prices = f_prices.result()
            rate   = f_rate.result()
    except httpx.HTTPStatusError as e:
        status = e.response.status_code
        if status == 401:
            raise HTTPException(status_code=401, detail="TOKEN_EXPIRED")
        if status == 403:
            raise HTTPException(status_code=403, detail="IP_NOT_ALLOWED: Toss 개발자 콘솔에서 현재 IP를 허용 목록에 추가해주세요.")
        if status == 429:
            raise HTTPException(status_code=429, detail="Toss API 요청 한도 초과.")
        raise HTTPException(status_code=502, detail=f"Toss 서버 오류 ({status})")
    except httpx.ConnectError:
        raise HTTPException(status_code=503, detail="인터넷 연결을 확인해주세요.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"서버 오류: {e}")

    # Toss에서 받은 신선한 가격으로 즉시 응답 계산 (DB 저장 전)
    result = []
    for h in rows:
        h = dict(h)
        price   = prices.get(h["ticker"], h["current_price"])
        ret     = ((price - h["avg_price"]) / h["avg_price"] * 100) if h["avg_price"] else 0
        val_raw = h["qty"] * price
        val_krw = val_raw * rate if h["currency"] == "USD" else val_raw
        result.append({**h, "current_price": price, "ret": ret, "valKRW": val_krw})

    # DB 저장은 응답 반환 후 백그라운드에서 처리
    background_tasks.add_task(_save_sync_to_db, prices, rate)

    return {"ok": True, "updated": len(prices), "rate": rate, "holdings": result}


# ── Accounts ──────────────────────────────────────────────────────────
@app.get("/api/accounts")
def get_accounts(conn: Conn):
    rate_row = conn.execute("SELECT value FROM settings WHERE key = 'usd_krw_rate'").fetchone()
    usd_krw = float(rate_row["value"]) if rate_row else 1334.0

    accounts = conn.execute("SELECT * FROM accounts ORDER BY id").fetchall()
    result = []

    for acc in accounts:
        acc_id = acc["id"]

        # 입출금 통화별 집계
        flows = conn.execute(
            "SELECT type, amount, currency FROM account_flows WHERE account_id = ?", (acc_id,)
        ).fetchall()
        krw_deposited = usd_deposited = 0.0
        for f in flows:
            sign = 1 if f["type"] == "DEPOSIT" else -1
            if f["currency"] == "KRW":
                krw_deposited += sign * f["amount"]
            else:
                usd_deposited += sign * f["amount"]

        # 환전 반영 (KRW↔USD 잔액 이동)
        exchanges = conn.execute(
            "SELECT from_amount, from_currency, to_amount, to_currency FROM account_exchanges WHERE account_id = ?",
            (acc_id,)
        ).fetchall()
        for ex in exchanges:
            if ex["from_currency"] == "KRW":
                krw_deposited -= ex["from_amount"]
                usd_deposited += ex["to_amount"]
            else:
                usd_deposited -= ex["from_amount"]
                krw_deposited += ex["to_amount"]

        # 거래 통화별 집계
        txs = conn.execute(
            "SELECT side, qty, ticker, total, currency FROM transactions WHERE account_id = ?", (acc_id,)
        ).fetchall()
        krw_buy = krw_sell = usd_buy = usd_sell = 0.0
        ticker_net: dict = {}
        ticker_currency: dict = {}
        for tx in txs:
            if tx["currency"] == "KRW":
                if tx["side"] == "BUY": krw_buy += tx["total"]
                else: krw_sell += tx["total"]
            else:
                if tx["side"] == "BUY": usd_buy += tx["total"]
                else: usd_sell += tx["total"]
            delta = tx["qty"] if tx["side"] == "BUY" else -tx["qty"]
            ticker_net[tx["ticker"]] = ticker_net.get(tx["ticker"], 0.0) + delta
            ticker_currency[tx["ticker"]] = tx["currency"]

        krw_realized = krw_deposited - krw_buy + krw_sell
        usd_realized = usd_deposited - usd_buy + usd_sell

        # 미실현 평가금액 (통화별)
        krw_unrealized = usd_unrealized = 0.0
        for ticker, qty in ticker_net.items():
            if qty > 0:
                row = conn.execute("SELECT current_price FROM holdings WHERE ticker = ?", (ticker,)).fetchone()
                if row and row["current_price"]:
                    if ticker_currency.get(ticker) == "KRW":
                        krw_unrealized += qty * row["current_price"]
                    else:
                        usd_unrealized += qty * row["current_price"]

        krw_total = krw_realized + krw_unrealized
        usd_total = usd_realized + usd_unrealized
        total_krw = krw_total + usd_total * usd_krw
        net_deposited_krw = krw_deposited + usd_deposited * usd_krw
        profit = total_krw - net_deposited_krw

        result.append({
            "id": acc_id,
            "name": acc["name"],
            # 통화별 원화 기준
            "krw_total": krw_total,
            "usd_total": usd_total,
            "usd_total_krw": usd_total * usd_krw,
            "total_krw": total_krw,
            "krw_realized": krw_realized,
            "usd_realized": usd_realized,
            "realized_krw": krw_realized + usd_realized * usd_krw,
            "krw_net_deposited": krw_deposited,
            "usd_net_deposited": usd_deposited,
            "net_deposited_krw": net_deposited_krw,
            "profit": profit,
        })

    return result


@app.get("/api/cash")
def get_cash(conn: Conn):
    """전 계좌 합산 현금 잔고 반환"""
    accounts = conn.execute("SELECT id FROM accounts").fetchall()
    total_krw = 0.0
    total_usd = 0.0
    for acc in accounts:
        krw, usd = _compute_cash_balance(conn, acc["id"])
        total_krw += krw
        total_usd += usd
    return {"KRW": max(0.0, total_krw), "USD": max(0.0, total_usd)}


@app.post("/api/accounts")
def create_account(body: AccountCreate, conn: Conn):
    try:
        conn.execute("INSERT INTO accounts (name) VALUES (?)", (body.name.strip(),))
        return {"ok": True}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/accounts/{account_id}")
def delete_account(account_id: int, conn: Conn):
    conn.execute("BEGIN")
    try:
        conn.execute("DELETE FROM account_flows WHERE account_id = ?", (account_id,))
        conn.execute("UPDATE transactions SET account_id = NULL WHERE account_id = ?", (account_id,))
        conn.execute("DELETE FROM accounts WHERE id = ?", (account_id,))
        conn.execute("COMMIT")
        return {"ok": True}
    except Exception as e:
        conn.execute("ROLLBACK")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/accounts/{account_id}/flows")
def get_flows(account_id: int, conn: Conn):
    flows = conn.execute(
        "SELECT id, type, amount, currency, date, memo, created_at FROM account_flows WHERE account_id = ?",
        (account_id,)
    ).fetchall()
    exchanges = conn.execute(
        "SELECT id, from_amount, from_currency, to_amount, to_currency, rate, date, memo, created_at FROM account_exchanges WHERE account_id = ?",
        (account_id,)
    ).fetchall()

    flow_list = [{"kind": "flow", **dict(f)} for f in flows]
    exchange_list = [{"kind": "exchange", "type": "EXCHANGE", **dict(e)} for e in exchanges]
    # created_at으로 정렬 — 테이블별 독립 id로 교차 비교하면 순서가 틀림
    merged = sorted(
        flow_list + exchange_list,
        key=lambda x: x.get("created_at") or x["date"],
        reverse=True
    )
    return merged


@app.post("/api/accounts/{account_id}/exchanges")
def add_exchange(account_id: int, body: AccountExchangeCreate, conn: Conn):
    if body.from_currency == body.to_currency:
        raise HTTPException(status_code=400, detail="같은 통화 간 환전은 불가합니다.")
    acc = conn.execute("SELECT id FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    krw_cash, usd_cash = _compute_cash_balance(conn, account_id)
    if body.from_currency == "KRW" and body.from_amount > krw_cash + 0.01:
        raise HTTPException(status_code=400, detail=f"원화 잔액이 부족합니다. (보유 ₩{krw_cash:,.0f})")
    if body.from_currency == "USD" and body.from_amount > usd_cash + 0.0001:
        raise HTTPException(status_code=400, detail=f"달러 잔액이 부족합니다. (보유 ${usd_cash:.2f})")
    conn.execute(
        "INSERT INTO account_exchanges (account_id, from_amount, from_currency, to_amount, to_currency, rate, date, memo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
        (account_id, body.from_amount, body.from_currency, body.to_amount, body.to_currency, body.rate, body.date, body.memo)
    )
    return {"ok": True}


@app.patch("/api/accounts/{account_id}/exchanges/{exchange_id}")
def update_exchange(account_id: int, exchange_id: int, body: AccountExchangeUpdate, conn: Conn):
    ex = conn.execute(
        "SELECT id FROM account_exchanges WHERE id = ? AND account_id = ?", (exchange_id, account_id)
    ).fetchone()
    if not ex:
        raise HTTPException(status_code=404, detail="환전 내역을 찾을 수 없습니다.")
    krw_cash, usd_cash = _compute_cash_balance(conn, account_id, exclude_exchange_id=exchange_id)
    if body.from_currency == "KRW" and body.from_amount > krw_cash + 0.01:
        raise HTTPException(status_code=400, detail=f"원화 잔액이 부족합니다. (사용 가능 ₩{krw_cash:,.0f})")
    if body.from_currency == "USD" and body.from_amount > usd_cash + 0.0001:
        raise HTTPException(status_code=400, detail=f"달러 잔액이 부족합니다. (사용 가능 ${usd_cash:.2f})")
    conn.execute(
        "UPDATE account_exchanges SET from_amount=?, from_currency=?, to_amount=?, to_currency=?, rate=?, date=?, memo=? WHERE id=?",
        (body.from_amount, body.from_currency, body.to_amount, body.to_currency, body.rate, body.date, body.memo, exchange_id)
    )
    return {"ok": True}


@app.post("/api/accounts/{account_id}/flows")
def add_flow(account_id: int, body: AccountFlowCreate, conn: Conn):
    if body.type not in ("DEPOSIT", "WITHDRAW"):
        raise HTTPException(status_code=400, detail="type은 DEPOSIT 또는 WITHDRAW여야 합니다.")
    acc = conn.execute("SELECT id FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    conn.execute(
        "INSERT INTO account_flows (account_id, type, amount, currency, date, memo, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
        (account_id, body.type, body.amount, body.currency, body.date, body.memo)
    )
    return {"ok": True}


@app.delete("/api/accounts/{account_id}/flows/{flow_id}")
def delete_flow(account_id: int, flow_id: int, conn: Conn):
    flow = conn.execute(
        "SELECT id FROM account_flows WHERE id = ? AND account_id = ?", (flow_id, account_id)
    ).fetchone()
    if not flow:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    conn.execute("DELETE FROM account_flows WHERE id = ?", (flow_id,))
    return {"ok": True}


@app.delete("/api/accounts/{account_id}/exchanges/{exchange_id}")
def delete_exchange(account_id: int, exchange_id: int, conn: Conn):
    ex = conn.execute(
        "SELECT id FROM account_exchanges WHERE id = ? AND account_id = ?", (exchange_id, account_id)
    ).fetchone()
    if not ex:
        raise HTTPException(status_code=404, detail="환전 내역을 찾을 수 없습니다.")
    conn.execute("DELETE FROM account_exchanges WHERE id = ?", (exchange_id,))
    return {"ok": True}


@app.patch("/api/accounts/{account_id}/flows/{flow_id}")
def update_flow(account_id: int, flow_id: int, body: AccountFlowUpdate, conn: Conn):
    flow = conn.execute(
        "SELECT id FROM account_flows WHERE id = ? AND account_id = ?", (flow_id, account_id)
    ).fetchone()
    if not flow:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    if body.type not in ("DEPOSIT", "WITHDRAW"):
        raise HTTPException(status_code=400, detail="type은 DEPOSIT 또는 WITHDRAW여야 합니다.")
    conn.execute(
        "UPDATE account_flows SET type=?, amount=?, currency=?, date=?, memo=? WHERE id=?",
        (body.type, body.amount, body.currency, body.date, body.memo, flow_id)
    )
    return {"ok": True}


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
        rows = parse_krx(dir_path) + parse_krx_etf(dir_path) + parse_nasdaq(dir_path) + parse_other(dir_path)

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
