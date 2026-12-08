import os
from dataclasses import dataclass
from functools import cache


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_publishable_key: str
    food_scan_daily_limit: int

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"

    @property
    def jwt_issuer(self) -> str:
        return f"{self.supabase_url}/auth/v1"


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing environment variable {name}")
    return value


def _positive_int(name: str, default: int) -> int:
    value = int(os.environ.get(name, "").strip() or default)
    if value < 1:
        raise RuntimeError(f"{name} must be at least 1")
    return value


@cache
def get_settings() -> Settings:
    """Read once per process. ANTHROPIC_API_KEY is read by the Anthropic client itself."""
    return Settings(
        supabase_url=_required("SUPABASE_URL").rstrip("/"),
        supabase_publishable_key=_required("SUPABASE_PUBLISHABLE_KEY"),
        food_scan_daily_limit=_positive_int("FOOD_SCAN_DAILY_LIMIT", 30),
    )
