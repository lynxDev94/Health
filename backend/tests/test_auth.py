import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from backend.auth import get_jwks_client
from backend.main import app
from backend.tests.helpers import OTHER_KEY, USER_ID, StaticKey, auth_header, make_token

RSA_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)

TEXT_SCAN = "/api/py/food/scan/text"
BODY = {"text": "2 eggs"}


def test_health_needs_no_token(client: TestClient) -> None:
    response = client.get("/api/py/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_valid_token_passes(client: TestClient) -> None:
    assert client.post(TEXT_SCAN, json=BODY, headers=auth_header()).status_code == 200


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer"},
        {"Authorization": "Basic abc"},
        {"Authorization": "Bearer not-a-jwt"},
    ],
    ids=["missing", "empty", "wrong-scheme", "garbage"],
)
def test_missing_or_malformed_token_is_refused(client: TestClient, headers: dict[str, str]) -> None:
    response = client.post(TEXT_SCAN, json=BODY, headers=headers)
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


@pytest.mark.parametrize(
    "token",
    [
        make_token(expires_in=-60),
        make_token(aud="anon"),
        make_token(iss="https://evil.test/auth/v1"),
        make_token(role="anon"),
        make_token(key=OTHER_KEY),
    ],
    ids=["expired", "wrong-audience", "wrong-issuer", "anon-role", "wrong-key"],
)
def test_bad_tokens_are_refused(client: TestClient, token: str) -> None:
    response = client.post(TEXT_SCAN, json=BODY, headers=auth_header(token))
    assert response.status_code == 401
    assert response.json() == {
        "code": "unauthorized",
        "message": "Your session has expired. Reload the page.",
    }


def test_token_cannot_choose_a_different_algorithm_than_its_key(client: TestClient) -> None:
    claims = {"sub": USER_ID, "aud": "authenticated", "role": "authenticated", "exp": 9999999999}
    token = jwt.encode(claims, RSA_KEY, algorithm="RS256")
    response = client.post(TEXT_SCAN, json=BODY, headers=auth_header(token))
    assert response.status_code == 401


def test_key_with_a_symmetric_algorithm_is_refused(client: TestClient) -> None:
    class SymmetricJwks:
        def get_signing_key_from_jwt(self, token: str) -> StaticKey:
            return StaticKey(key=b"secret", algorithm_name="HS256")

    app.dependency_overrides[get_jwks_client] = SymmetricJwks
    assert client.post(TEXT_SCAN, json=BODY, headers=auth_header()).status_code == 401


def test_unreachable_key_set_is_a_503_not_a_pass(client: TestClient) -> None:
    class DownJwks:
        def get_signing_key_from_jwt(self, token: str) -> StaticKey:
            raise jwt.PyJWKClientConnectionError("down")

    app.dependency_overrides[get_jwks_client] = DownJwks
    response = client.post(TEXT_SCAN, json=BODY, headers=auth_header())
    assert response.status_code == 503
    assert response.json()["code"] == "server_error"


def test_api_docs_are_not_public(client: TestClient) -> None:
    assert client.get("/api/py/docs").status_code == 404
    assert client.get("/api/py/openapi.json").status_code == 404
