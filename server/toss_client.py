import os
import time
import httpx
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

BASE_URL = "https://openapi.tossinvest.com"

# .env 키 이름 그대로 사용
_CLIENT_ID     = os.getenv("API_KEY")      # client_id
_CLIENT_SECRET = os.getenv("SECRETE_KEY")  # client_secret (오타 유지)

# 인메모리 토큰 캐시 — 프로세스 재시작 전까지 유지
_token: str | None = None
_token_expires_at: float = 0


def _get_token() -> str:
    global _token, _token_expires_at

    # 만료 60초 전에 재발급
    if _token and time.time() < _token_expires_at - 60:
        return _token

    resp = httpx.post(
        f"{BASE_URL}/oauth2/token",
        data={
            "grant_type":    "client_credentials",
            "client_id":     _CLIENT_ID,
            "client_secret": _CLIENT_SECRET,
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    resp.raise_for_status()
    body = resp.json()
    _token = body["access_token"]
    _token_expires_at = time.time() + body["expires_in"]
    return _token


def get_prices(symbols: list[str]) -> dict[str, float]:
    """ticker 리스트 → {ticker: 현재가} — 국장/미장 한 번에 조회"""
    if not symbols:
        return {}

    token = _get_token()
    resp = httpx.get(
        f"{BASE_URL}/api/v1/prices",
        params={"symbols": ",".join(symbols)},
        headers={"Authorization": f"Bearer {token}"},
    )
    resp.raise_for_status()

    return {
        item["symbol"]: float(item["lastPrice"])
        for item in resp.json().get("result", [])
    }


def get_exchange_rate() -> float:
    """USD → KRW 환율 반환"""
    token = _get_token()
    resp = httpx.get(
        f"{BASE_URL}/api/v1/exchange-rate",
        params={"baseCurrency": "USD", "quoteCurrency": "KRW"},
        headers={"Authorization": f"Bearer {token}"},
    )
    resp.raise_for_status()
    return float(resp.json()["result"]["rate"])
