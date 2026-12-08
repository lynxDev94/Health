"""Shared test doubles and token helpers (imported by conftest and the test modules)."""

import time
from dataclasses import dataclass, field
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec

from backend.auth import UserContext
from backend.errors import AppError
from backend.food_scan.claude import ScanInput, ScanOutcome, TokenUsage
from backend.food_scan.models import ScanItem, ScanKind, ScanResult
from backend.food_scan.prompt import Prompt
from backend.settings import Settings
from backend.supabase_rpc import ScanFinish

TEST_SETTINGS = Settings(
    supabase_url="https://project.supabase.test",
    supabase_publishable_key="sb_publishable_test",
    food_scan_daily_limit=30,
)
USER_ID = "00000000-0000-4000-8000-0000000000a1"
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


@dataclass
class StaticKey:
    key: Any
    algorithm_name: str = "ES256"


class FakeJwks:
    """Stands in for PyJWKClient: always returns the test public key."""

    def get_signing_key_from_jwt(self, token: str) -> StaticKey:
        return StaticKey(SIGNING_KEY.public_key())


def make_token(
    *,
    key: ec.EllipticCurvePrivateKey = SIGNING_KEY,
    expires_in: int = 3600,
    **overrides: Any,
) -> str:
    claims: dict[str, Any] = {
        "sub": USER_ID,
        "aud": "authenticated",
        "iss": TEST_SETTINGS.jwt_issuer,
        "role": "authenticated",
        "exp": int(time.time()) + expires_in,
    }
    claims.update(overrides)
    return jwt.encode(claims, key, algorithm="ES256")


def auth_header(token: str | None = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {token or make_token()}"}


CHICKEN = ScanItem(
    name="Chicken breast, grilled",
    grams=150,
    kcal_per_100g=165,
    protein_per_100g=31,
    carbs_per_100g=0,
    fat_per_100g=3.6,
    confidence="medium",
)


@dataclass
class FakeScanner:
    result: ScanResult = field(default_factory=lambda: ScanResult(items=[CHICKEN], note=None))
    error: Exception | None = None
    calls: list[ScanInput] = field(default_factory=list)

    async def scan(self, scan_input: ScanInput, prompt: Prompt) -> ScanOutcome:
        self.calls.append(scan_input)
        if self.error:
            raise self.error
        return ScanOutcome(result=self.result, usage=TokenUsage(input=1200, output=150))


@dataclass
class FakeStore:
    start_error: AppError | None = None
    started: list[dict[str, Any]] = field(default_factory=list)
    finished: list[ScanFinish] = field(default_factory=list)

    async def start(
        self,
        user: UserContext,
        kind: ScanKind,
        prompt_version: str,
        model: str,
        daily_limit: int,
    ) -> str:
        if self.start_error:
            raise self.start_error
        self.started.append(
            {"user_id": user.user_id, "kind": kind, "version": prompt_version, "limit": daily_limit}
        )
        return "scan-1"

    async def finish(self, user: UserContext, scan_id: str, finish: ScanFinish) -> None:
        self.finished.append(finish)
