"""Calls Supabase (PostgREST) as the signed-in user: their JWT goes along, so RLS applies.
The backend holds no Supabase secret key."""

import logging
from dataclasses import dataclass
from typing import Any, Literal, Protocol

import httpx

from backend.auth import UserContext
from backend.errors import (
    ErrorCode,
    daily_limit_reached,
    not_allowed,
    server_error,
    unauthorized,
)
from backend.food_scan.models import ScanKind
from backend.settings import Settings

log = logging.getLogger(__name__)

# Raised by start_food_scan at the daily limit (supabase/migrations/20261212000001_food_scans.sql).
DAILY_LIMIT_SQLSTATE = "HS429"


@dataclass(frozen=True)
class ScanFinish:
    status: Literal["ok", "failed"]
    error_code: ErrorCode | None
    result: list[dict[str, Any]] | None
    input_tokens: int
    output_tokens: int
    cache_read_tokens: int
    cache_write_tokens: int
    latency_ms: int


class ScanStore(Protocol):
    async def start(
        self, user: UserContext, kind: ScanKind, prompt_version: str, model: str, daily_limit: int
    ) -> str: ...

    async def finish(self, user: UserContext, scan_id: str, finish: ScanFinish) -> None: ...


class RpcError(Exception):
    """A PostgREST error the caller may want to translate (by Postgres error code)."""

    def __init__(self, code: str | None, status: int) -> None:
        super().__init__(f"rpc failed: {status} {code}")
        self.code = code
        self.status = status


class SupabaseScanStore:
    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._settings = settings
        self._http = http

    async def start(
        self, user: UserContext, kind: ScanKind, prompt_version: str, model: str, daily_limit: int
    ) -> str:
        try:
            scan_id = await self._rpc(
                user,
                "start_food_scan",
                {
                    "p_kind": kind,
                    "p_prompt_version": prompt_version,
                    "p_model": model,
                    "p_daily_limit": daily_limit,
                },
            )
        except RpcError as error:
            if error.code == DAILY_LIMIT_SQLSTATE:
                raise daily_limit_reached(daily_limit) from error
            raise self._translate(error, "start_food_scan") from error
        if not isinstance(scan_id, str):
            raise server_error("Couldn't start the scan. Try again.")
        return scan_id

    async def finish(self, user: UserContext, scan_id: str, finish: ScanFinish) -> None:
        try:
            await self._rpc(
                user,
                "finish_food_scan",
                {
                    "p_id": scan_id,
                    "p_status": finish.status,
                    "p_error_code": finish.error_code,
                    "p_result": finish.result,
                    "p_input_tokens": finish.input_tokens,
                    "p_output_tokens": finish.output_tokens,
                    "p_cache_read_tokens": finish.cache_read_tokens,
                    "p_cache_write_tokens": finish.cache_write_tokens,
                    "p_latency_ms": finish.latency_ms,
                },
            )
        except RpcError as error:
            raise self._translate(error, "finish_food_scan") from error

    async def _rpc(self, user: UserContext, name: str, args: dict[str, Any]) -> Any:
        try:
            response = await self._http.post(
                f"{self._settings.supabase_url}/rest/v1/rpc/{name}",
                json=args,
                headers={
                    "apikey": self._settings.supabase_publishable_key,
                    "Authorization": f"Bearer {user.access_token}",
                },
            )
        except httpx.HTTPError as error:
            log.error("supabase_unreachable rpc=%s %s", name, type(error).__name__)
            raise server_error("Couldn't reach the database. Try again.") from error

        if not response.is_success:
            raise RpcError(_error_code(response), response.status_code)
        return response.json() if response.content else None

    @staticmethod
    def _translate(error: RpcError, name: str) -> Exception:
        if error.code == "42501":
            return not_allowed()
        if error.status == 401:
            return unauthorized()
        log.error("supabase_rpc_failed rpc=%s status=%s code=%s", name, error.status, error.code)
        return server_error()


def _error_code(response: httpx.Response) -> str | None:
    try:
        body = response.json()
    except ValueError:
        return None
    code = body.get("code") if isinstance(body, dict) else None
    return code if isinstance(code, str) else None
