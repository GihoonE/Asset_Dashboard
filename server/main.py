import sqlite3
import os
import re
from datetime import datetime, date
import calendar
from pathlib import Path
from typing import Annotated, Optional
from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx

from server.db import get_conn, init_db, DB_PATH
from server.ticker_sync import latest_dir, parse_krx, parse_krx_etf, parse_nasdaq, parse_other
from server.toss_client import get_prices, get_exchange_rate, refresh_credentials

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

class TossSettingsUpdate(BaseModel):
    api_key: Optional[str] = None
    secret_key: Optional[str] = None
    expiration_date: Optional[str] = None

class AccountCreate(BaseModel):
    name: str

class AssetNameUpdate(BaseModel):
    name: str

class AssetOrderUpdate(BaseModel):
    ids: list[int]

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

class BudgetAccountCreate(BaseModel):
    name: str
    type: str
    maturity_date: Optional[str] = None

class BudgetFlowCreate(BaseModel):
    type: str
    amount: float
    date: str
    memo: str = ""

class BudgetFlowUpdate(BaseModel):
    type: str
    amount: float
    date: str
    memo: str = ""

class AssetTransferCreate(BaseModel):
    from_kind: str
    from_account_id: int
    to_kind: str
    to_account_id: int
    amount: float
    date: str
    memo: str = ""

class BudgetEntryCreate(BaseModel):
    date: str
    type: str
    amount: float
    category: str = ""
    description: str = ""

class BudgetEntryUpdate(BaseModel):
    date: str
    type: str
    amount: float
    category: str = ""
    description: str = ""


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

    for transfer in conn.execute("SELECT from_kind, from_account_id, to_kind, to_account_id, amount FROM asset_transfers WHERE (from_kind = 'INVEST' AND from_account_id = ?) OR (to_kind = 'INVEST' AND to_account_id = ?)", (account_id, account_id)):
        if transfer["from_kind"] == "INVEST" and transfer["from_account_id"] == account_id: krw -= transfer["amount"]
        if transfer["to_kind"] == "INVEST" and transfer["to_account_id"] == account_id: krw += transfer["amount"]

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


@app.get("/api/realized-profits")
def get_realized_profits(year: int, conn: Conn, month: Optional[int] = None):
    if year < 2000 or year > 2100 or (month is not None and not 1 <= month <= 12):
        raise HTTPException(status_code=400, detail="올바른 기간을 선택해주세요.")
    rate_row = conn.execute("SELECT value FROM settings WHERE key = 'usd_krw_rate'").fetchone()
    usd_krw = float(rate_row["value"]) if rate_row else 1334.0
    positions = {}
    records = []
    for tx in conn.execute("SELECT * FROM transactions ORDER BY date ASC, id ASC").fetchall():
        ticker = tx["ticker"]
        position = positions.setdefault(ticker, {"qty": 0.0, "avg": 0.0})
        if tx["side"] == "BUY":
            new_qty = position["qty"] + tx["qty"]
            position["avg"] = (position["avg"] * position["qty"] + tx["price"] * tx["qty"]) / new_qty if new_qty else 0
            position["qty"] = new_qty
            continue
        qty = min(tx["qty"], position["qty"])
        profit = (tx["price"] - position["avg"]) * qty
        position["qty"] -= qty
        if position["qty"] <= 0:
            position["qty"] = 0
        records.append({
            "id": tx["id"], "date": tx["date"], "ticker": ticker, "name": tx["name"], "qty": qty,
            "sell_price": tx["price"], "avg_price": position["avg"], "currency": tx["currency"],
            "profit": profit, "profit_krw": profit * usd_krw if tx["currency"] == "USD" else profit,
            "return_pct": ((tx["price"] - position["avg"]) / position["avg"] * 100) if position["avg"] else 0,
        })
    prefix = f"{year}-{month:02d}" if month else str(year)
    filtered = [record for record in records if record["date"].startswith(prefix)]
    count = calendar.monthrange(year, month)[1] if month else 12
    series = []
    for index in range(1, count + 1):
        key = f"{year}-{month:02d}-{index:02d}" if month else f"{year}-{index:02d}"
        value = sum(record["profit_krw"] for record in filtered if record["date"].startswith(key))
        series.append({"key": key, "label": f"{index}일" if month else f"{index}월", "value": value})
    return {"records": list(reversed(filtered)), "series": series, "usd_krw": usd_krw}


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


# ── Toss API 설정 (.env) ────────────────────────────────────────────
ENV_PATH = Path(__file__).parent.parent / ".env"

def _read_env_value(key: str) -> Optional[str]:
    if not ENV_PATH.exists():
        return None
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        if line.startswith(f"{key}="):
            value = line.split("=", 1)[1].strip()
            # .env에서 흔히 쓰는 "..." / '...' 표기는 값의 일부가 아니다.
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            return value
    return None


def _write_env_values(values: dict[str, str]) -> None:
    """다른 .env 항목과 주석은 보존하면서 지정 키만 원자적으로 갱신한다."""
    lines = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    remaining = set(values)
    updated = []
    for line in lines:
        match = re.match(r"^([A-Z_]+)=", line)
        if match and match.group(1) in values:
            key = match.group(1)
            updated.append(f"{key}={values[key]}")
            remaining.discard(key)
        else:
            updated.append(line)
    if remaining:
        if updated and updated[-1] != "":
            updated.append("")
        updated.extend(f"{key}={values[key]}" for key in sorted(remaining))
    temp_path = ENV_PATH.with_suffix(".env.tmp")
    temp_path.write_text("\n".join(updated) + "\n", encoding="utf-8")
    os.replace(temp_path, ENV_PATH)


@app.get("/api/toss-settings")
def get_toss_settings():
    # API 키의 존재 여부조차 외부에 노출하지 않고, 사용자에게 필요한 만료일만 반환한다.
    return {"expiration_date": _read_env_value("TOSS_EXPIRATION_DATE")}


@app.put("/api/toss-settings")
def put_toss_settings(body: TossSettingsUpdate):
    api_key = body.api_key.strip() if body.api_key else ""
    secret_key = body.secret_key.strip() if body.secret_key else ""
    expiration_date = body.expiration_date.strip() if body.expiration_date else ""

    if expiration_date:
        valid_formats = ("%Y-%m-%d", "%Y-%m-%dT%H:%M", "%Y-%m-%d-%H:%M")
        try:
            next(datetime.strptime(expiration_date, fmt) for fmt in valid_formats)
        except ValueError:
            raise HTTPException(status_code=400, detail="만료일은 날짜와 시간 형식으로 입력해주세요.")

    values = {}
    if api_key:
        values["API_KEY"] = api_key
    if secret_key:
        values["SECRETE_KEY"] = secret_key
    if expiration_date:
        values["TOSS_EXPIRATION_DATE"] = expiration_date
    if not values:
        raise HTTPException(status_code=400, detail="변경할 설정을 입력해주세요.")

    _write_env_values(values)
    refresh_credentials(api_key or None, secret_key or None)
    return {"ok": True, "expiration_date": expiration_date or _read_env_value("TOSS_EXPIRATION_DATE")}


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

    accounts = conn.execute("SELECT * FROM accounts ORDER BY sort_order, id").fetchall()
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

        for transfer in conn.execute("SELECT from_kind, from_account_id, to_kind, to_account_id, amount FROM asset_transfers WHERE (from_kind = 'INVEST' AND from_account_id = ?) OR (to_kind = 'INVEST' AND to_account_id = ?)", (acc_id, acc_id)):
            if transfer["from_kind"] == "INVEST" and transfer["from_account_id"] == acc_id: krw_deposited -= transfer["amount"]
            if transfer["to_kind"] == "INVEST" and transfer["to_account_id"] == acc_id: krw_deposited += transfer["amount"]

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

@app.patch("/api/accounts/{account_id}")
def rename_account(account_id: int, body: AssetNameUpdate, conn: Conn):
    name = body.name.strip()
    if not name: raise HTTPException(status_code=400, detail="이름을 입력해주세요.")
    if conn.execute("UPDATE accounts SET name = ? WHERE id = ?", (name, account_id)).rowcount == 0:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    return {"ok": True}

@app.put("/api/account-orders")
def order_accounts(body: AssetOrderUpdate, conn: Conn):
    conn.execute("BEGIN")
    try:
        for index, account_id in enumerate(body.ids): conn.execute("UPDATE accounts SET sort_order = ? WHERE id = ?", (index, account_id))
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK"); raise
    return {"ok": True}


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


# ── Budget Accounts (현금 · 예적금) ───────────────────────────────────
@app.get("/api/budget/accounts")
def get_budget_accounts(conn: Conn):
    accounts = conn.execute("SELECT * FROM budget_accounts ORDER BY sort_order, id").fetchall()
    result = []
    for acc in accounts:
        flows = conn.execute(
            "SELECT type, amount FROM budget_flows WHERE account_id = ?", (acc["id"],)
        ).fetchall()
        balance = sum(f["amount"] if f["type"] == "DEPOSIT" else -f["amount"] for f in flows)
        for transfer in conn.execute("SELECT from_kind, from_account_id, to_kind, to_account_id, amount FROM asset_transfers WHERE (from_kind = 'BUDGET' AND from_account_id = ?) OR (to_kind = 'BUDGET' AND to_account_id = ?)", (acc["id"], acc["id"])):
            if transfer["from_kind"] == "BUDGET" and transfer["from_account_id"] == acc["id"]: balance -= transfer["amount"]
            if transfer["to_kind"] == "BUDGET" and transfer["to_account_id"] == acc["id"]: balance += transfer["amount"]
        result.append({"id": acc["id"], "name": acc["name"], "type": acc["type"], "maturity_date": acc["maturity_date"], "balance": balance})
    return result


@app.post("/api/budget/accounts")
def create_budget_account(body: BudgetAccountCreate, conn: Conn):
    if body.type not in ("CASH", "SAVINGS"):
        raise HTTPException(status_code=400, detail="type은 CASH 또는 SAVINGS여야 합니다.")
    maturity_date = body.maturity_date.strip() if body.maturity_date else None
    if body.type == "SAVINGS" and not maturity_date:
        raise HTTPException(status_code=400, detail="예적금 만기일을 입력해주세요.")
    if maturity_date:
        try:
            datetime.strptime(maturity_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="만기일은 YYYY-MM-DD 형식으로 입력해주세요.")
    try:
        cur = conn.execute(
            "INSERT INTO budget_accounts (name, type, maturity_date) VALUES (?, ?, ?)",
            (body.name.strip(), body.type, maturity_date),
        )
        return {"ok": True, "id": cur.lastrowid}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.patch("/api/budget/accounts/{account_id}")
def rename_budget_account(account_id: int, body: AssetNameUpdate, conn: Conn):
    name = body.name.strip()
    if not name: raise HTTPException(status_code=400, detail="이름을 입력해주세요.")
    if conn.execute("UPDATE budget_accounts SET name = ? WHERE id = ?", (name, account_id)).rowcount == 0:
        raise HTTPException(status_code=404, detail="자산을 찾을 수 없습니다.")
    return {"ok": True}

@app.put("/api/budget-account-orders")
def order_budget_accounts(body: AssetOrderUpdate, conn: Conn):
    conn.execute("BEGIN")
    try:
        for index, account_id in enumerate(body.ids): conn.execute("UPDATE budget_accounts SET sort_order = ? WHERE id = ?", (index, account_id))
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK"); raise
    return {"ok": True}


@app.delete("/api/budget/accounts/{account_id}")
def delete_budget_account(account_id: int, conn: Conn):
    conn.execute("BEGIN")
    try:
        conn.execute("DELETE FROM budget_flows WHERE account_id = ?", (account_id,))
        conn.execute("DELETE FROM budget_accounts WHERE id = ?", (account_id,))
        conn.execute("COMMIT")
        return {"ok": True}
    except Exception as e:
        conn.execute("ROLLBACK")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/budget/accounts/{account_id}/flows")
def get_budget_flows(account_id: int, conn: Conn):
    flows = conn.execute(
        "SELECT * FROM budget_flows WHERE account_id = ? ORDER BY created_at DESC, id DESC",
        (account_id,)
    ).fetchall()
    return [dict(f) for f in flows]


@app.post("/api/budget/accounts/{account_id}/flows")
def add_budget_flow(account_id: int, body: BudgetFlowCreate, conn: Conn):
    if body.type not in ("DEPOSIT", "WITHDRAW"):
        raise HTTPException(status_code=400, detail="type은 DEPOSIT 또는 WITHDRAW여야 합니다.")
    acc = conn.execute("SELECT id FROM budget_accounts WHERE id = ?", (account_id,)).fetchone()
    if not acc:
        raise HTTPException(status_code=404, detail="계좌를 찾을 수 없습니다.")
    conn.execute(
        "INSERT INTO budget_flows (account_id, type, amount, date, memo, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))",
        (account_id, body.type, body.amount, body.date, body.memo)
    )
    return {"ok": True}


@app.patch("/api/budget/accounts/{account_id}/flows/{flow_id}")
def update_budget_flow(account_id: int, flow_id: int, body: BudgetFlowUpdate, conn: Conn):
    flow = conn.execute(
        "SELECT id FROM budget_flows WHERE id = ? AND account_id = ?", (flow_id, account_id)
    ).fetchone()
    if not flow:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    conn.execute(
        "UPDATE budget_flows SET type=?, amount=?, date=?, memo=? WHERE id=?",
        (body.type, body.amount, body.date, body.memo, flow_id)
    )
    return {"ok": True}


@app.delete("/api/budget/accounts/{account_id}/flows/{flow_id}")
def delete_budget_flow(account_id: int, flow_id: int, conn: Conn):
    flow = conn.execute(
        "SELECT id FROM budget_flows WHERE id = ? AND account_id = ?", (flow_id, account_id)
    ).fetchone()
    if not flow:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    conn.execute("DELETE FROM budget_flows WHERE id = ?", (flow_id,))
    return {"ok": True}


@app.post("/api/asset-transfers")
def create_asset_transfer(body: AssetTransferCreate, conn: Conn):
    if body.from_kind not in ("INVEST", "BUDGET") or body.to_kind not in ("INVEST", "BUDGET"):
        raise HTTPException(status_code=400, detail="올바른 자산을 선택해주세요.")
    if body.from_kind == body.to_kind and body.from_account_id == body.to_account_id:
        raise HTTPException(status_code=400, detail="같은 자산으로는 이체할 수 없습니다.")
    if body.amount <= 0:
        raise HTTPException(status_code=400, detail="이체 금액을 입력해주세요.")
    try:
        datetime.strptime(body.date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="올바른 날짜를 입력해주세요.")
    tables = {"INVEST": "accounts", "BUDGET": "budget_accounts"}
    for kind, account_id in ((body.from_kind, body.from_account_id), (body.to_kind, body.to_account_id)):
        if not conn.execute(f"SELECT id FROM {tables[kind]} WHERE id = ?", (account_id,)).fetchone():
            raise HTTPException(status_code=404, detail="자산을 찾을 수 없습니다.")
    conn.execute("""INSERT INTO asset_transfers (from_kind, from_account_id, to_kind, to_account_id, amount, date, memo, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))""",
                 (body.from_kind, body.from_account_id, body.to_kind, body.to_account_id, body.amount, body.date, body.memo))
    return {"ok": True}


# ── Budget trends (선택 기간 말일 기준 자산 스냅샷) ───────────────────
@app.get("/api/budget/trends")
def get_budget_trends(year: int, conn: Conn, month: Optional[int] = None):
    if year < 2000 or year > 2100 or (month is not None and not 1 <= month <= 12):
        raise HTTPException(status_code=400, detail="올바른 기간을 선택해주세요.")

    last_day = calendar.monthrange(year, month)[1] if month else 31
    end_date = date(year, month or 12, last_day).isoformat()
    rate_row = conn.execute("SELECT value FROM settings WHERE key = 'usd_krw_rate'").fetchone()
    usd_krw = float(rate_row["value"]) if rate_row else 1334.0

    groups = {"invest": [], "cash": [], "savings": []}

    # 투자계좌: 선택일 이전의 입출금·환전·매매로 현금을, 보유 수량으로 주식 평가액을 재구성한다.
    for acc in conn.execute("SELECT id, name FROM accounts ORDER BY id").fetchall():
        account_id = acc["id"]
        krw = usd = 0.0
        for flow in conn.execute("SELECT type, amount, currency FROM account_flows WHERE account_id = ? AND date <= ?", (account_id, end_date)):
            sign = 1 if flow["type"] == "DEPOSIT" else -1
            if flow["currency"] == "KRW": krw += sign * flow["amount"]
            else: usd += sign * flow["amount"]
        for transfer in conn.execute("SELECT from_kind, from_account_id, to_kind, to_account_id, amount FROM asset_transfers WHERE date <= ? AND ((from_kind = 'INVEST' AND from_account_id = ?) OR (to_kind = 'INVEST' AND to_account_id = ?))", (end_date, account_id, account_id)):
            if transfer["from_kind"] == "INVEST" and transfer["from_account_id"] == account_id: krw -= transfer["amount"]
            if transfer["to_kind"] == "INVEST" and transfer["to_account_id"] == account_id: krw += transfer["amount"]
        for exchange in conn.execute("SELECT from_amount, from_currency, to_amount, to_currency FROM account_exchanges WHERE account_id = ? AND date <= ?", (account_id, end_date)):
            if exchange["from_currency"] == "KRW":
                krw -= exchange["from_amount"]; usd += exchange["to_amount"]
            else:
                usd -= exchange["from_amount"]; krw += exchange["to_amount"]
        quantities = {}
        for tx in conn.execute("SELECT ticker, side, qty, total, currency FROM transactions WHERE account_id = ? AND date <= ?", (account_id, end_date)):
            sign = 1 if tx["side"] == "BUY" else -1
            if tx["currency"] == "KRW": krw -= sign * tx["total"]
            else: usd -= sign * tx["total"]
            quantities[tx["ticker"]] = quantities.get(tx["ticker"], 0) + sign * tx["qty"]
        stock_krw = 0.0
        for ticker, qty in quantities.items():
            if qty <= 0:
                continue
            holding = conn.execute("SELECT current_price, currency FROM holdings WHERE ticker = ?", (ticker,)).fetchone()
            if holding:
                value = qty * holding["current_price"]
                stock_krw += value * usd_krw if holding["currency"] == "USD" else value
        groups["invest"].append({"id": account_id, "name": acc["name"], "amount": krw + usd * usd_krw + stock_krw})

    for acc in conn.execute("SELECT id, name, type, maturity_date FROM budget_accounts ORDER BY id").fetchall():
        balance = 0.0
        for flow in conn.execute("SELECT type, amount FROM budget_flows WHERE account_id = ? AND date <= ?", (acc["id"], end_date)):
            balance += flow["amount"] if flow["type"] == "DEPOSIT" else -flow["amount"]
        for transfer in conn.execute("SELECT from_kind, from_account_id, to_kind, to_account_id, amount FROM asset_transfers WHERE date <= ? AND ((from_kind = 'BUDGET' AND from_account_id = ?) OR (to_kind = 'BUDGET' AND to_account_id = ?))", (end_date, acc["id"], acc["id"])):
            if transfer["from_kind"] == "BUDGET" and transfer["from_account_id"] == acc["id"]: balance -= transfer["amount"]
            if transfer["to_kind"] == "BUDGET" and transfer["to_account_id"] == acc["id"]: balance += transfer["amount"]
        key = "cash" if acc["type"] == "CASH" else "savings"
        groups[key].append({"id": acc["id"], "name": acc["name"], "amount": balance, "maturity_date": acc["maturity_date"]})

    totals = {key: sum(item["amount"] for item in items) for key, items in groups.items()}
    return {"end_date": end_date, "groups": groups, "totals": totals, "grand_total": sum(totals.values())}


# ── Budget Entries (지출·수입 내역) ───────────────────────────────────
@app.get("/api/budget/entries")
def get_budget_entries(year: int, month: int, conn: Conn):
    prefix = f"{year}-{str(month).zfill(2)}"
    rows = conn.execute(
        "SELECT * FROM budget_entries WHERE date LIKE ? ORDER BY date ASC, created_at ASC, id ASC",
        (f"{prefix}-%",)
    ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/budget/entries")
def create_budget_entry(body: BudgetEntryCreate, conn: Conn):
    if body.type not in ("INCOME", "EXPENSE"):
        raise HTTPException(status_code=400, detail="type은 INCOME 또는 EXPENSE여야 합니다.")
    cur = conn.execute(
        "INSERT INTO budget_entries (date, type, amount, category, description, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))",
        (body.date, body.type, body.amount, body.category, body.description)
    )
    return {"ok": True, "id": cur.lastrowid}


@app.patch("/api/budget/entries/{entry_id}")
def update_budget_entry(entry_id: int, body: BudgetEntryUpdate, conn: Conn):
    if body.type not in ("INCOME", "EXPENSE"):
        raise HTTPException(status_code=400, detail="type은 INCOME 또는 EXPENSE여야 합니다.")
    entry = conn.execute("SELECT id FROM budget_entries WHERE id = ?", (entry_id,)).fetchone()
    if not entry:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    conn.execute(
        "UPDATE budget_entries SET date=?, type=?, amount=?, category=?, description=? WHERE id=?",
        (body.date, body.type, body.amount, body.category, body.description, entry_id)
    )
    return {"ok": True}


@app.delete("/api/budget/entries/{entry_id}")
def delete_budget_entry(entry_id: int, conn: Conn):
    entry = conn.execute("SELECT id FROM budget_entries WHERE id = ?", (entry_id,)).fetchone()
    if not entry:
        raise HTTPException(status_code=404, detail="내역을 찾을 수 없습니다.")
    conn.execute("DELETE FROM budget_entries WHERE id = ?", (entry_id,))
    return {"ok": True}


@app.get("/api/budget/transfers")
def get_budget_transfers(year: int, month: int, conn: Conn):
    pattern = f"{year}-{str(month).zfill(2)}-%"
    rows = conn.execute("""
        SELECT t.id, t.amount, t.date, t.memo,
               t.from_account_id, t.to_account_id,
               fa.name AS from_name, ta.name AS to_name
        FROM asset_transfers t
        JOIN budget_accounts fa ON fa.id = t.from_account_id
        JOIN budget_accounts ta ON ta.id = t.to_account_id
        WHERE t.from_kind = 'BUDGET' AND t.to_kind = 'BUDGET'
          AND t.date LIKE ?
        ORDER BY t.date ASC, t.created_at ASC, t.id ASC
    """, (pattern,)).fetchall()
    return [dict(r) for r in rows]


@app.delete("/api/budget/transfers/{transfer_id}")
def delete_budget_transfer(transfer_id: int, conn: Conn):
    row = conn.execute(
        "SELECT id FROM asset_transfers WHERE id = ? AND from_kind = 'BUDGET' AND to_kind = 'BUDGET'",
        (transfer_id,)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="이체 내역을 찾을 수 없습니다.")
    conn.execute("DELETE FROM asset_transfers WHERE id = ?", (transfer_id,))
    return {"ok": True}
