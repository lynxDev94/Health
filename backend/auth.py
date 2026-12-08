import logging
from dataclasses import dataclass
from functools import cache
from typing import Annotated, Any, Final, Protocol

import jwt
from fastapi import Depends, Header

from backend.errors import AppError, unauthorized
from backend.settings import Settings, get_settings

log = logging.getLogger(__name__)

# Supabase signs with ES256 (asymmetric keys, published as JWKS). Never accept HS256 or "none".
ALGORITHMS: Final = ("ES256", "RS256")


@dataclass(frozen=True)
class UserContext:
    user_id: str
    # Sent on to Supabase so RLS applies to every query made for this user.
    access_token: str


class SigningKeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> Any: ...


@cache
def get_jwks_client() -> SigningKeySource:
    # Caches the key set for 10 minutes, so a warm function doesn't fetch it per request.
    return jwt.PyJWKClient(get_settings().jwks_url, lifespan=600, timeout=5)


def verify_token(token: str, settings: Settings, keys: SigningKeySource) -> UserContext:
    try:
        signing_key = keys.get_signing_key_from_jwt(token)
        # Only the algorithm of the key that signed it, so a token can't pick a mismatched one.
        algorithm = signing_key.algorithm_name
        if algorithm not in ALGORITHMS:
            raise unauthorized()
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWKClientConnectionError as error:
        log.error("jwks_unreachable: %s", error)
        raise AppError("server_error", 503, "Couldn't check your session. Try again.") from error
    except jwt.PyJWTError as error:
        raise unauthorized() from error

    if claims.get("role") != "authenticated":
        raise unauthorized()
    return UserContext(user_id=str(claims["sub"]), access_token=token)


def current_user(
    settings: Annotated[Settings, Depends(get_settings)],
    keys: Annotated[SigningKeySource, Depends(get_jwks_client)],
    authorization: Annotated[str | None, Header()] = None,
) -> UserContext:
    """FastAPI dependency: the verified user, or 401. A plain `def`, so FastAPI runs it in a
    worker thread and the (blocking) first JWKS fetch doesn't stall other requests."""
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise unauthorized()
    return verify_token(token.strip(), settings, keys)
