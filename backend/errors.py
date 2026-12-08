"""The API's error contract: every error reaches the client as JSON `{code, message}`."""

from typing import Literal

ErrorCode = Literal[
    "unauthorized",
    "not_allowed",
    "daily_limit",
    "ai_unavailable",
    "ai_billing",
    "bad_input",
    "no_food",
    "invalid_output",
    "server_error",
]


class AppError(Exception):
    """An error the client gets as JSON `{code, message}` with this HTTP status."""

    def __init__(self, code: ErrorCode, status: int, message: str) -> None:
        super().__init__(message)
        self.code: ErrorCode = code
        self.status = status
        self.message = message


def unauthorized() -> AppError:
    return AppError("unauthorized", 401, "Your session has expired. Reload the page.")


def not_allowed() -> AppError:
    return AppError("not_allowed", 403, "This account doesn't have access.")


def daily_limit_reached(limit: int) -> AppError:
    message = f"You've used your {limit} scans for the last 24 hours. Enter this meal manually."
    return AppError("daily_limit", 429, message)


def bad_input(message: str, status: int = 400) -> AppError:
    return AppError("bad_input", status, message)


def ai_unavailable() -> AppError:
    return AppError(
        "ai_unavailable",
        503,
        "The food scanner isn't reachable right now. Try again or enter it manually.",
    )


def ai_billing() -> AppError:
    return AppError(
        "ai_billing", 503, "AI scanning is paused right now. Use barcode or manual entry."
    )


def invalid_output() -> AppError:
    return AppError(
        "invalid_output", 502, "Couldn't read the estimate. Try again or enter it manually."
    )


def no_food() -> AppError:
    return AppError("no_food", 422, "Couldn't estimate this one. Enter it manually.")


def server_error(message: str = "Something went wrong. Try again.") -> AppError:
    return AppError("server_error", 503, message)
