import pytest

from backend.food_scan.models import ScanItem
from backend.food_scan.rules import kcal_from_macros, macros_consistent, to_response_item


def item(**overrides: object) -> ScanItem:
    values: dict[str, object] = {
        "name": "White rice, cooked",
        "grams": 200,
        "kcal_per_100g": 130,
        "protein_per_100g": 2.7,
        "carbs_per_100g": 28,
        "fat_per_100g": 0.3,
        "confidence": "high",
    }
    values.update(overrides)
    return ScanItem.model_validate(values)


def test_kcal_from_macros_uses_atwater_factors() -> None:
    assert kcal_from_macros(protein=10, carbs=20, fat=5) == 165


@pytest.mark.parametrize(
    ("kcal", "protein", "carbs", "fat", "expected"),
    [
        (130, 2.7, 28, 0.3, True),  # rice
        (884, 0, 0, 100, True),  # oil
        (165, 31, 0, 3.6, True),  # chicken
        (400, 2.7, 28, 0.3, False),  # kcal far above the macros
        (50, 20, 20, 10, False),  # kcal far below the macros
        (2, 0.3, 0, 0, True),  # black coffee: too small to judge
    ],
)
def test_macros_consistent(
    kcal: float, protein: float, carbs: float, fat: float, expected: bool
) -> None:
    assert macros_consistent(kcal, protein, carbs, fat) is expected


def test_consistent_item_keeps_its_confidence() -> None:
    assert to_response_item(item()).confidence == "high"


def test_inconsistent_item_drops_to_low_confidence() -> None:
    assert to_response_item(item(kcal_per_100g=400)).confidence == "low"


def test_values_are_rounded_to_one_decimal() -> None:
    result = to_response_item(item(grams=123.456, protein_per_100g=2.6666))
    assert result.grams == 123.5
    assert result.per100.protein == 2.7


def test_tiny_grams_never_round_to_zero() -> None:
    assert to_response_item(item(grams=0.01)).grams == 0.1
