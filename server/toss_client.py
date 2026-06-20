import os
import time
import threading
import httpx
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")

BASE_URL = "https://openapi.tossinvest.com"

# 인메모리 토큰 캐시 — 프로세스 재시작 전까지 유지
_token: str | None = None
_token_expires_at: float = 0
_token_lock = threading.Lock()  # 병렬 호출 시 중복 발급 방지


def _get_token() -> str:
    global _token, _token_expires_at

    # 빠른 경로: 락 없이 유효성 체크
    if _token and time.time() < _token_expires_at - 60:
        return _token

    # 만료됐거나 없으면 락 잡고 재발급 (double-checked locking)
    with _token_lock:
        if _token and time.time() < _token_expires_at - 60:
            return _token  # 다른 스레드가 이미 재발급함

        client_id = os.getenv("API_KEY")
        client_secret = os.getenv("SECRETE_KEY")
        if not client_id or not client_secret:
            raise RuntimeError("Toss API 키를 설정에서 입력해주세요.")

        resp = httpx.post(
            f"{BASE_URL}/oauth2/token",
            data={
                "grant_type":    "client_credentials",
                "client_id":     client_id,
                "client_secret": client_secret,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        resp.raise_for_status()
        body = resp.json()
        _token = body["access_token"]
        _token_expires_at = time.time() + body["expires_in"]
        return _token


def _invalidate_token():
    """토큰 캐시 무효화 — 다음 호출 시 재발급 유도"""
    global _token, _token_expires_at
    _token = None
    _token_expires_at = 0


def refresh_credentials(api_key: str | None = None, secret_key: str | None = None):
    """설정 저장 후 새 키를 즉시 적용하고 기존 토큰을 폐기한다."""
    if api_key:
        os.environ["API_KEY"] = api_key
    if secret_key:
        os.environ["SECRETE_KEY"] = secret_key
    _invalidate_token()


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
    if resp.status_code == 401:
        # 서버 내부에서 토큰이 만료된 경우 — 캐시 무효화 후 재발급 유도
        _invalidate_token()
        raise httpx.HTTPStatusError("token_expired", request=resp.request, response=resp)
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
    if resp.status_code == 401:
        _invalidate_token()
        raise httpx.HTTPStatusError("token_expired", request=resp.request, response=resp)
    resp.raise_for_status()
    return float(resp.json()["result"]["rate"])
