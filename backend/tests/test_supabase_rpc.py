import json

import httpx
import pytest
import respx

from backend.auth import UserContext
from backend.errors import AppError
from backend.supabase_rpc import ScanFinish, SupabaseScanStore
from backend.tests.helpers import TEST_SETTINGS

USER = UserContext(user_id="u1", access_token="user-jwt")
START_URL = f"{TEST_SETTINGS.supabase_url}/rest/v1/rpc/start_food_scan"


@pytest.fixture
def store() -> SupabaseScanStore:
    return SupabaseScanStore(TEST_SETTINGS, httpx.AsyncClient())


@respx.mock
async def test_start_sends_the_users_token_and_returns_the_id(store: SupabaseScanStore) -> None:
    route = respx.post(START_URL).mock(return_value=httpx.Response(200, json="scan-uuid"))

    assert await store.start(USER, "photo", "food_scan.v1", "m", 30) == "scan-uuid"
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer user-jwt"
    assert request.headers["apikey"] == TEST_SETTINGS.supabase_publishable_key


@pytest.mark.parametrize(
    ("status", "body", "code"),
    [
        (400, {"code": "HS429", "message": "daily scan limit reached"}, "daily_limit"),
        (403, {"code": "42501", "message": "not allowed"}, "not_allowed"),
        (401, {"code": "PGRST301", "message": "JWT expired"}, "unauthorized"),
        (500, {"code": "XX000", "message": "boom"}, "server_error"),
    ],
)
@respx.mock
async def test_database_errors_map_to_codes(
    store: SupabaseScanStore, status: int, body: dict[str, str], code: str
) -> None:
    respx.post(START_URL).mock(return_value=httpx.Response(status, json=body))
    with pytest.raises(AppError) as error:
        await store.start(USER, "photo", "food_scan.v1", "m", 30)
    assert error.value.code == code


@respx.mock
async def test_network_failure_is_a_503(store: SupabaseScanStore) -> None:
    respx.post(START_URL).mock(side_effect=httpx.ConnectError("down"))
    with pytest.raises(AppError) as error:
        await store.start(USER, "photo", "food_scan.v1", "m", 30)
    assert error.value.status == 503


@respx.mock
async def test_finish_sends_the_outcome(store: SupabaseScanStore) -> None:
    url = f"{TEST_SETTINGS.supabase_url}/rest/v1/rpc/finish_food_scan"
    route = respx.post(url).mock(return_value=httpx.Response(204))
    finish = ScanFinish(
        status="failed",
        error_code="no_food",
        result=None,
        input_tokens=10,
        output_tokens=2,
        cache_read_tokens=0,
        cache_write_tokens=0,
        latency_ms=1234,
    )
    await store.finish(USER, "scan-uuid", finish)
    body = json.loads(route.calls.last.request.content)
    assert body["p_id"] == "scan-uuid"
    assert body["p_status"] == "failed"
    assert body["p_error_code"] == "no_food"
    assert body["p_latency_ms"] == 1234
