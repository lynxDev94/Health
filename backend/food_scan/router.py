import json
import logging
import time
from dataclasses import asdict
from typing import Annotated, Literal
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Header, Query, Request
from pydantic import TypeAdapter, ValidationError

from backend.auth import UserContext, current_user
from backend.clients import get_scan_store, get_scanner
from backend.errors import AppError, ErrorCode, bad_input, no_food
from backend.food_scan.claude import (
    FoodScanner,
    ImageMediaType,
    ScanFailed,
    ScanInput,
    TokenUsage,
)
from backend.food_scan.models import (
    ErrorResponse,
    Hint,
    ResponseItem,
    ScanResponse,
    TextScanRequest,
)
from backend.food_scan.prompt import Prompt, load_prompt
from backend.food_scan.rules import to_response_item
from backend.settings import Settings, get_settings
from backend.supabase_rpc import ScanFinish, ScanStore

log = logging.getLogger(__name__)
router = APIRouter(tags=["food scan"])

# The client sends a resized JPEG well under 1 MB; Vercel refuses bodies over 4.5 MB anyway.
MAX_IMAGE_BYTES = 4 * 1024 * 1024

ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    status: {"model": ErrorResponse} for status in (400, 401, 403, 413, 422, 429, 502, 503)
}
IMAGE_BODY = {
    "requestBody": {
        "required": True,
        "content": {
            media: {"schema": {"type": "string", "format": "binary"}}
            for media in ("image/jpeg", "image/png", "image/webp")
        },
    }
}


def sniff_image_type(data: bytes) -> ImageMediaType | None:
    """Trusts the bytes, not the Content-Type header."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


async def read_image_body(request: Request) -> bytes:
    """The raw request body, in memory only (never spooled to a temp file), capped in size."""
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_IMAGE_BYTES:
        raise bad_input("That photo is too large. Try again.", status=413)
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_IMAGE_BYTES:
            raise bad_input("That photo is too large. Try again.", status=413)
    return bytes(data)


HINT = TypeAdapter(Hint)


def read_hint(header: str | None) -> str | None:
    """The photo's hint comes in a header (the body is the image), percent-encoded so any
    language fits; never in the URL, which ends up in request logs."""
    if header is None or not header.strip():
        return None
    try:
        return HINT.validate_python(unquote(header, errors="strict"))
    except (UnicodeDecodeError, ValidationError) as error:
        raise bad_input("Keep the hint under 200 characters.") from error


@router.post("/food/scan/image", responses=ERROR_RESPONSES, openapi_extra=IMAGE_BODY)
async def scan_image(
    request: Request,
    kind: Annotated[Literal["photo", "label"], Query()],
    user: Annotated[UserContext, Depends(current_user)],
    scanner: Annotated[FoodScanner, Depends(get_scanner)],
    store: Annotated[ScanStore, Depends(get_scan_store)],
    settings: Annotated[Settings, Depends(get_settings)],
    x_scan_hint: Annotated[str | None, Header()] = None,
) -> ScanResponse:
    hint = read_hint(x_scan_hint)
    image = await read_image_body(request)
    media_type = sniff_image_type(image)
    if media_type is None:
        raise bad_input("That file isn't a photo we can read (JPEG, PNG or WebP).")
    scan_input = ScanInput(kind=kind, image=image, media_type=media_type, hint=hint)
    return await run_scan(scan_input, user, scanner, store, settings)


@router.post("/food/scan/text", responses=ERROR_RESPONSES)
async def scan_text(
    body: TextScanRequest,
    user: Annotated[UserContext, Depends(current_user)],
    scanner: Annotated[FoodScanner, Depends(get_scanner)],
    store: Annotated[ScanStore, Depends(get_scan_store)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ScanResponse:
    scan_input = ScanInput(kind="text", text=body.text, hint=body.hint)
    return await run_scan(scan_input, user, scanner, store, settings)


async def run_scan(
    scan_input: ScanInput,
    user: UserContext,
    scanner: FoodScanner,
    store: ScanStore,
    settings: Settings,
) -> ScanResponse:
    """Start (counts toward the limit) → ask Claude → check the numbers → record the outcome.
    Every started scan is finished and traced, whatever happens in between."""
    prompt = load_prompt()
    scan_id = await store.start(
        user, scan_input.kind, prompt.version, prompt.model, settings.food_scan_daily_limit
    )
    started = time.perf_counter()

    try:
        outcome = await scanner.scan(scan_input, prompt)
    except AppError as error:
        usage = error.usage if isinstance(error, ScanFailed) else TokenUsage()
        await record(store, user, scan_id, scan_input, prompt, failed(error.code, usage, started))
        raise
    except Exception:
        await record(
            store, user, scan_id, scan_input, prompt, failed("server_error", TokenUsage(), started)
        )
        raise

    items = [to_response_item(item) for item in outcome.result.items]
    if not items:
        await record(
            store, user, scan_id, scan_input, prompt, failed("no_food", outcome.usage, started)
        )
        raise no_food()

    await record(store, user, scan_id, scan_input, prompt, succeeded(items, outcome.usage, started))
    return ScanResponse(
        scan_id=scan_id,
        kind=scan_input.kind,
        prompt_version=prompt.version,
        items=items,
        note=outcome.result.note,
    )


def elapsed_ms(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)


def succeeded(items: list[ResponseItem], usage: TokenUsage, started: float) -> ScanFinish:
    return ScanFinish(
        status="ok",
        error_code=None,
        result=[item.model_dump() for item in items],
        input_tokens=usage.input,
        output_tokens=usage.output,
        cache_read_tokens=usage.cache_read,
        cache_write_tokens=usage.cache_write,
        latency_ms=elapsed_ms(started),
    )


def failed(code: ErrorCode, usage: TokenUsage, started: float) -> ScanFinish:
    return ScanFinish(
        status="failed",
        error_code=code,
        result=None,
        input_tokens=usage.input,
        output_tokens=usage.output,
        cache_read_tokens=usage.cache_read,
        cache_write_tokens=usage.cache_write,
        latency_ms=elapsed_ms(started),
    )


async def record(
    store: ScanStore,
    user: UserContext,
    scan_id: str,
    scan_input: ScanInput,
    prompt: Prompt,
    finish: ScanFinish,
) -> None:
    """Saves the outcome and writes one structured log line (the trace; no image, no text).
    Failing to save must not turn a good scan into an error for the user."""
    trace = {k: v for k, v in asdict(finish).items() if k != "result"}
    log.info(
        json.dumps(
            {
                "event": "food_scan",
                "user_id": user.user_id,
                "scan_id": scan_id,
                "kind": scan_input.kind,
                "prompt_version": prompt.version,
                "model": prompt.model,
                **trace,
            }
        )
    )
    try:
        await store.finish(user, scan_id, finish)
    except AppError as error:
        log.error("food_scan_finish_failed scan_id=%s code=%s", scan_id, error.code)
