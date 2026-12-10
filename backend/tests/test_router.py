import json
from pathlib import Path

import httpx2
import pytest
from fastapi.testclient import TestClient

from backend.errors import AppError, daily_limit_reached, invalid_output
from backend.food_scan.claude import ScanFailed, TokenUsage
from backend.food_scan.models import ScanResponse, ScanResult
from backend.food_scan.prompt import CURRENT_VERSION
from backend.food_scan.router import MAX_IMAGE_BYTES, sniff_image_type
from backend.tests.helpers import USER_ID, FakeScanner, FakeStore, auth_header

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 100
FIXTURE = Path(__file__).parent / "fixtures" / "scan_response.json"


def post_image(client: TestClient, body: bytes, kind: str = "photo") -> httpx2.Response:
    return client.post(
        f"/api/py/food/scan/image?kind={kind}",
        content=body,
        headers={**auth_header(), "Content-Type": "image/jpeg"},
    )


def test_photo_scan_returns_items_and_records_the_scan(
    client: TestClient, scanner: FakeScanner, store: FakeStore
) -> None:
    response = client.post(
        "/api/py/food/scan/image?kind=photo",
        content=JPEG,
        headers={**auth_header(), "Content-Type": "image/jpeg"},
    )

    assert response.status_code == 200
    body = ScanResponse.model_validate(response.json())
    assert body.scan_id == "scan-1"
    assert body.items[0].per100.kcal == 165
    assert body.items[0].grams == 150
    assert scanner.calls[0].image == JPEG
    assert scanner.calls[0].media_type == "image/jpeg"
    assert store.started == [
        {"user_id": USER_ID, "kind": "photo", "version": CURRENT_VERSION, "limit": 30}
    ]
    assert store.finished[0].status == "ok"
    assert store.finished[0].input_tokens == 1200
    assert store.finished[0].result is not None


def test_text_scan(client: TestClient, scanner: FakeScanner) -> None:
    response = client.post(
        "/api/py/food/scan/text", json={"text": "  2 eggs  "}, headers=auth_header()
    )
    assert response.status_code == 200
    assert scanner.calls[0].text == "2 eggs"
    assert scanner.calls[0].kind == "text"


def test_photo_hint_comes_percent_encoded_in_a_header(
    client: TestClient, scanner: FakeScanner
) -> None:
    response = client.post(
        "/api/py/food/scan/image?kind=photo",
        content=JPEG,
        headers={
            **auth_header(),
            "Content-Type": "image/jpeg",
            "X-Scan-Hint": "it%E2%80%99s%20chicken%2C%20about%20200%20g",
        },
    )
    assert response.status_code == 200
    assert scanner.calls[0].hint == "it\u2019s chicken, about 200 g"


def test_photo_without_a_hint_has_none(client: TestClient, scanner: FakeScanner) -> None:
    assert post_image(client, JPEG).status_code == 200
    assert scanner.calls[0].hint is None


@pytest.mark.parametrize("hint", ["x" * 201, "%E2%28%A1"])
def test_a_bad_photo_hint_is_refused_before_scanning(
    client: TestClient, scanner: FakeScanner, store: FakeStore, hint: str
) -> None:
    response = client.post(
        "/api/py/food/scan/image?kind=photo",
        content=JPEG,
        headers={**auth_header(), "Content-Type": "image/jpeg", "X-Scan-Hint": hint},
    )
    assert response.status_code == 400
    assert scanner.calls == []
    assert store.started == []


def test_text_scan_takes_a_hint(client: TestClient, scanner: FakeScanner) -> None:
    response = client.post(
        "/api/py/food/scan/text",
        json={"text": "schnitzel, 180 g", "hint": "  it's chicken  "},
        headers=auth_header(),
    )
    assert response.status_code == 200
    assert scanner.calls[0].hint == "it's chicken"


def test_a_blank_text_hint_is_no_hint(client: TestClient, scanner: FakeScanner) -> None:
    response = client.post(
        "/api/py/food/scan/text",
        json={"text": "schnitzel", "hint": "   "},
        headers=auth_header(),
    )
    assert response.status_code == 200
    assert scanner.calls[0].hint is None


def test_text_hint_is_capped(client: TestClient, scanner: FakeScanner) -> None:
    response = client.post(
        "/api/py/food/scan/text",
        json={"text": "schnitzel", "hint": "x" * 201},
        headers=auth_header(),
    )
    assert response.status_code == 400
    assert scanner.calls == []


@pytest.mark.parametrize("text", ["", "   ", "x" * 501])
def test_text_must_be_1_to_500_characters(
    client: TestClient, scanner: FakeScanner, text: str
) -> None:
    response = client.post("/api/py/food/scan/text", json={"text": text}, headers=auth_header())
    assert response.status_code == 400
    assert response.json()["code"] == "bad_input"
    assert scanner.calls == []


def test_unknown_kind_is_refused(client: TestClient) -> None:
    response = post_image(client, JPEG, kind="text")
    assert response.status_code == 400


def test_non_image_body_is_refused(client: TestClient, store: FakeStore) -> None:
    response = post_image(client, b"%PDF-1.7 not a photo")
    assert response.status_code == 400
    assert response.json()["code"] == "bad_input"
    assert store.started == []  # the limit isn't spent on a bad upload


def test_too_large_image_is_refused(client: TestClient, scanner: FakeScanner) -> None:
    response = post_image(client, JPEG + b"\x00" * MAX_IMAGE_BYTES)
    assert response.status_code == 413
    assert scanner.calls == []


def test_daily_limit_comes_back_as_429(client: TestClient, store: FakeStore) -> None:
    store.start_error = daily_limit_reached(30)
    response = post_image(client, JPEG)
    assert response.status_code == 429
    assert response.json() == {
        "code": "daily_limit",
        "message": "You've used your 30 scans for the last 24 hours. Enter this meal manually.",
    }


def test_no_food_found_is_422_and_recorded(
    client: TestClient, scanner: FakeScanner, store: FakeStore
) -> None:
    scanner.result = ScanResult(items=[], note=None)
    response = post_image(client, JPEG)
    assert response.status_code == 422
    assert response.json()["code"] == "no_food"
    assert store.finished[0].status == "failed"
    assert store.finished[0].error_code == "no_food"


def test_ai_errors_are_recorded_and_returned(
    client: TestClient, scanner: FakeScanner, store: FakeStore
) -> None:
    scanner.error = AppError("ai_billing", 503, "AI scanning is paused right now.")
    response = post_image(client, JPEG)
    assert response.status_code == 503
    assert response.json()["code"] == "ai_billing"
    assert store.finished[0].error_code == "ai_billing"


def test_failed_scan_records_the_tokens_it_used(
    client: TestClient, scanner: FakeScanner, store: FakeStore
) -> None:
    scanner.error = ScanFailed(invalid_output(), TokenUsage(input=2000, output=300))
    assert post_image(client, JPEG).status_code == 502
    assert store.finished[0].error_code == "invalid_output"
    assert (store.finished[0].input_tokens, store.finished[0].output_tokens) == (2000, 300)


def test_unexpected_error_is_still_recorded(
    client: TestClient, scanner: FakeScanner, store: FakeStore
) -> None:
    scanner.error = RuntimeError("bug")
    response = post_image(client, JPEG)
    assert response.status_code == 500
    assert response.json()["code"] == "server_error"
    assert store.finished[0].status == "failed"
    assert store.finished[0].error_code == "server_error"


def test_failure_to_record_does_not_fail_a_good_scan(client: TestClient, store: FakeStore) -> None:
    async def broken_finish(*_args: object) -> None:
        raise AppError("server_error", 503, "db down")

    store.finish = broken_finish  # type: ignore[method-assign, assignment]
    assert post_image(client, JPEG).status_code == 200


@pytest.mark.parametrize(
    ("data", "expected"),
    [(JPEG, "image/jpeg"), (PNG, "image/png"), (WEBP, "image/webp"), (b"GIF89a", None)],
)
def test_sniff_image_type(data: bytes, expected: str | None) -> None:
    assert sniff_image_type(data) == expected


def test_shared_fixture_matches_the_response_model() -> None:
    """The same file is parsed by the Zod schema in lib/food/scan (contract test)."""
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
    assert ScanResponse.model_validate(fixture).model_dump() == fixture
