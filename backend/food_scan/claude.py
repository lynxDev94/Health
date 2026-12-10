import asyncio
import base64
import logging
from dataclasses import dataclass
from typing import Literal, Protocol, Self, cast

import anthropic
import httpx2
from anthropic.types import ImageBlockParam, Message, MessageParam, TextBlockParam
from pydantic import ValidationError

from backend.errors import AppError, ai_billing, ai_unavailable, invalid_output, no_food
from backend.food_scan.models import ScanKind, ScanResult
from backend.food_scan.prompt import Prompt

log = logging.getLogger(__name__)

ImageMediaType = Literal["image/jpeg", "image/png", "image/webp"]

# Per request to the API; the SDK retries once on top (connection errors, 429, 5xx).
REQUEST_TIMEOUT = httpx2.Timeout(20.0, connect=5.0)
# The whole scan, retries included. Must stay below the browser's abort (50 s) and
# Vercel's maxDuration (60 s), so the outcome is always recorded before anything is cut off.
SCAN_DEADLINE_SECONDS = 35.0
# The first answer plus one retry when it fails validation.
MAX_ATTEMPTS = 2


@dataclass(frozen=True)
class ScanInput:
    kind: ScanKind
    text: str | None = None
    image: bytes | None = None
    media_type: ImageMediaType | None = None
    # The user's correction ("it's chicken, about 200 g"), sent with a repeat scan.
    hint: str | None = None


@dataclass(frozen=True)
class TokenUsage:
    input: int = 0
    output: int = 0
    cache_read: int = 0
    cache_write: int = 0

    @classmethod
    def from_message(cls, message: Message) -> Self:
        usage = message.usage
        return cls(
            input=usage.input_tokens,
            output=usage.output_tokens,
            cache_read=usage.cache_read_input_tokens or 0,
            cache_write=usage.cache_creation_input_tokens or 0,
        )

    def __add__(self, other: "TokenUsage") -> "TokenUsage":
        return TokenUsage(
            input=self.input + other.input,
            output=self.output + other.output,
            cache_read=self.cache_read + other.cache_read,
            cache_write=self.cache_write + other.cache_write,
        )


@dataclass(frozen=True)
class ScanOutcome:
    result: ScanResult
    usage: TokenUsage


class ScanFailed(AppError):
    """An AppError that also carries the tokens already spent, so failures are traced too."""

    def __init__(self, error: AppError, usage: TokenUsage) -> None:
        super().__init__(error.code, error.status, error.message)
        self.usage = usage


def total(spent: list[TokenUsage]) -> TokenUsage:
    return sum(spent, TokenUsage())


class FoodScanner(Protocol):
    async def scan(self, scan_input: ScanInput, prompt: Prompt) -> ScanOutcome: ...


class MessagesApi(Protocol):
    async def create(self, **kwargs: object) -> Message: ...


def tagged(tag: str, text: str) -> TextBlockParam:
    """User text as a data block. Escaped, so it can never close its tag and step outside."""
    escaped = text.replace("<", "&lt;").replace(">", "&gt;")
    return {"type": "text", "text": f"<{tag}>\n{escaped}\n</{tag}>"}


def user_content(scan_input: ScanInput) -> list[TextBlockParam | ImageBlockParam]:
    """The user turn: the input kind, then the image or the typed text as tagged data, then
    the user's hint (if any) as tagged data too."""
    instruction: TextBlockParam = {"type": "text", "text": f"Input: {scan_input.kind}"}
    hint = [tagged("user_hint", scan_input.hint)] if scan_input.hint else []
    if scan_input.image is not None and scan_input.media_type is not None:
        image: ImageBlockParam = {
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": scan_input.media_type,
                "data": base64.standard_b64encode(scan_input.image).decode("ascii"),
            },
        }
        return [image, instruction, *hint]
    return [instruction, tagged("meal_description", scan_input.text or ""), *hint]


def response_text(message: Message) -> str:
    return "".join(block.text for block in message.content if block.type == "text")


class ClaudeFoodScanner:
    def __init__(self, messages: MessagesApi) -> None:
        self._messages = messages

    async def scan(self, scan_input: ScanInput, prompt: Prompt) -> ScanOutcome:
        spent: list[TokenUsage] = []
        try:
            async with asyncio.timeout(SCAN_DEADLINE_SECONDS):
                return await self._attempts(scan_input, prompt, spent)
        except TimeoutError as error:
            log.warning("food_scan_deadline seconds=%s", SCAN_DEADLINE_SECONDS)
            raise ScanFailed(ai_unavailable(), total(spent)) from error

    async def _attempts(
        self, scan_input: ScanInput, prompt: Prompt, spent: list[TokenUsage]
    ) -> ScanOutcome:
        """Appends each answer's tokens to `spent`, so a timeout still knows what was used."""
        conversation: list[MessageParam] = [{"role": "user", "content": user_content(scan_input)}]

        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                message = await self._create(prompt, conversation)
            except AppError as error:
                raise ScanFailed(error, total(spent)) from error
            spent.append(TokenUsage.from_message(message))
            usage = total(spent)

            if message.stop_reason == "refusal":
                log.warning("food_scan_refused attempt=%d", attempt)
                raise ScanFailed(no_food(), usage)
            if message.stop_reason == "max_tokens":
                log.warning("food_scan_max_tokens attempt=%d", attempt)
                raise ScanFailed(invalid_output(), usage)

            try:
                result = ScanResult.model_validate_json(response_text(message))
            except ValidationError as error:
                log.warning(
                    "food_scan_invalid_output attempt=%d errors=%d", attempt, error.error_count()
                )
                # Retry: show the model its own answer and what was wrong with it.
                answer = cast(list[TextBlockParam], [b.to_dict() for b in message.content])
                conversation += [
                    {"role": "assistant", "content": answer},
                    {
                        "role": "user",
                        "content": "That JSON failed validation:\n"
                        f"{error.json(include_url=False, include_input=False)}\n"
                        "Return the corrected JSON only.",
                    },
                ]
                continue
            return ScanOutcome(result=result, usage=usage)

        raise ScanFailed(invalid_output(), total(spent))

    async def _create(self, prompt: Prompt, conversation: list[MessageParam]) -> Message:
        try:
            return await self._messages.create(
                model=prompt.model,
                max_tokens=prompt.max_tokens,
                # Stable system prompt first, cached; the per-request input comes after it.
                system=[
                    {"type": "text", "text": prompt.system, "cache_control": {"type": "ephemeral"}}
                ],
                messages=conversation,
                output_config={
                    "effort": prompt.effort,
                    "format": {
                        "type": "json_schema",
                        "schema": anthropic.transform_schema(ScanResult),
                    },
                },
                timeout=REQUEST_TIMEOUT,
            )
        except (
            anthropic.PaymentRequiredError,
            anthropic.EnforcedSpendLimitReachedError,
            anthropic.ContractSpendLimitReachedError,
            anthropic.OrganizationOnHoldError,
        ) as error:
            log.error("food_scan_billing status=%s type=%s", error.status_code, error.type)
            raise ai_billing() from error
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as error:
            log.error("food_scan_api_key_rejected status=%s", error.status_code)
            raise ai_unavailable() from error
        except anthropic.APIStatusError as error:
            # 429, 5xx, 529 overloaded (after the SDK's retry), or a 400 we caused.
            level = logging.ERROR if error.status_code == 400 else logging.WARNING
            log.log(level, "food_scan_api_error status=%s type=%s", error.status_code, error.type)
            raise ai_unavailable() from error
        except anthropic.APIConnectionError as error:
            log.warning("food_scan_connection_error %s", type(error).__name__)
            raise ai_unavailable() from error
        except anthropic.APIError as error:
            # Anything else from the SDK, e.g. a response it couldn't parse.
            log.error("food_scan_sdk_error %s", type(error).__name__)
            raise ai_unavailable() from error
