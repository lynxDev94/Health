from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from backend.auth import get_jwks_client
from backend.clients import get_scan_store, get_scanner
from backend.main import app
from backend.settings import get_settings
from backend.tests.helpers import TEST_SETTINGS, FakeJwks, FakeScanner, FakeStore


@pytest.fixture
def scanner() -> FakeScanner:
    return FakeScanner()


@pytest.fixture
def store() -> FakeStore:
    return FakeStore()


@pytest.fixture
def client(scanner: FakeScanner, store: FakeStore) -> Iterator[TestClient]:
    app.dependency_overrides = {
        get_settings: lambda: TEST_SETTINGS,
        get_jwks_client: FakeJwks,
        get_scanner: lambda: scanner,
        get_scan_store: lambda: store,
    }
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client
    app.dependency_overrides = {}
