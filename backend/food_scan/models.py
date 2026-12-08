from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.errors import ErrorCode

ScanKind = Literal["photo", "label", "text"]
Confidence = Literal["high", "medium", "low"]

# --- What Claude returns (structured output). Ranges match the meal_items column checks. ---


class ScanItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    grams: float = Field(gt=0, le=5000, description="Estimated weight eaten, in grams")
    kcal_per_100g: float = Field(ge=0, le=900)
    protein_per_100g: float = Field(ge=0, le=100)
    carbs_per_100g: float = Field(ge=0, le=100)
    fat_per_100g: float = Field(ge=0, le=100)
    confidence: Confidence


class ScanResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[ScanItem] = Field(max_length=30)
    note: str | None = Field(
        default=None,
        max_length=200,
        description="One short sentence for the user, e.g. what was hard to see. Null if none.",
    )


# --- The API's own request and response bodies. ---


class TextScanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class Per100(BaseModel):
    kcal: float
    protein: float
    carbs: float
    fat: float


class ResponseItem(BaseModel):
    name: str
    grams: float
    per100: Per100
    confidence: Confidence


class ScanResponse(BaseModel):
    scan_id: str
    kind: ScanKind
    prompt_version: str
    items: list[ResponseItem]
    note: str | None


class ErrorResponse(BaseModel):
    code: ErrorCode
    message: str
