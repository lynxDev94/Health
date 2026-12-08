"""Long-lived HTTP clients, opened once per process by the app's lifespan (backend/main.py)
and handed to routes as FastAPI dependencies. Tests replace the dependencies instead."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, cast

import anthropic
import httpx
from fastapi import Depends, FastAPI, Request

from backend.food_scan.claude import (
    REQUEST_TIMEOUT,
    ClaudeFoodScanner,
    FoodScanner,
    MessagesApi,
)
from backend.settings import Settings, get_settings
from backend.supabase_rpc import ScanStore, SupabaseScanStore


def new_claude_client() -> anthropic.AsyncAnthropic:
    # Reads ANTHROPIC_API_KEY from the environment.
    return anthropic.AsyncAnthropic(timeout=REQUEST_TIMEOUT, max_retries=1)


def scanner_for(claude: anthropic.AsyncAnthropic) -> FoodScanner:
    # The SDK's overloaded `create` doesn't match a simple Protocol for mypy; it does at runtime.
    return ClaudeFoodScanner(cast(MessagesApi, claude.messages))


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(timeout=5.0) as http, new_claude_client() as claude:
        app.state.http = http
        app.state.claude = claude
        yield


def get_scanner(request: Request) -> FoodScanner:
    claude: anthropic.AsyncAnthropic = request.app.state.claude
    return scanner_for(claude)


def get_scan_store(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> ScanStore:
    http: httpx.AsyncClient = request.app.state.http
    return SupabaseScanStore(settings, http)
