"""Pure rules applied to the model's items. Numbers are checked in code, not trusted."""

from backend.food_scan.models import Confidence, Per100, ResponseItem, ScanItem

# Atwater factors. Fibre and alcohol make real foods deviate a little, hence the tolerance.
KCAL_PER_G_PROTEIN = 4
KCAL_PER_G_CARBS = 4
KCAL_PER_G_FAT = 9
# Relative gap between stated kcal and kcal from macros above which the numbers don't add up.
MACRO_TOLERANCE = 0.25
# Below this many kcal per 100 g (water, black coffee) the relative check is meaningless.
MIN_KCAL_TO_CHECK = 40


def kcal_from_macros(protein: float, carbs: float, fat: float) -> float:
    return protein * KCAL_PER_G_PROTEIN + carbs * KCAL_PER_G_CARBS + fat * KCAL_PER_G_FAT


def macros_consistent(kcal: float, protein: float, carbs: float, fat: float) -> bool:
    expected = kcal_from_macros(protein, carbs, fat)
    if max(kcal, expected) < MIN_KCAL_TO_CHECK:
        return True
    return abs(kcal - expected) / max(kcal, expected) <= MACRO_TOLERANCE


def round1(value: float) -> float:
    return round(value, 1)


def to_response_item(item: ScanItem) -> ResponseItem:
    """Rounds to the database's one decimal and lowers confidence when the macros don't add up."""
    consistent = macros_consistent(
        item.kcal_per_100g, item.protein_per_100g, item.carbs_per_100g, item.fat_per_100g
    )
    confidence: Confidence = item.confidence if consistent else "low"
    return ResponseItem(
        name=item.name,
        grams=max(0.1, round1(item.grams)),
        per100=Per100(
            kcal=round1(item.kcal_per_100g),
            protein=round1(item.protein_per_100g),
            carbs=round1(item.carbs_per_100g),
            fat=round1(item.fat_per_100g),
        ),
        confidence=confidence,
    )
