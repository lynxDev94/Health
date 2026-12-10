from typing import Any

from evals.food_scan.run import (
    CaseResult,
    case_rules,
    find_baseline,
    passed,
    regressed,
    rescored,
    unranged_vague_cases,
)

VAGUE = {"id": "pasta", "vague": True, "expected_kcal_range": [450, 750]}
EXACT = {"id": "eggs", "tolerance": 0.2}


def result(case_id: str, kcal: float, error: float, **rules: Any) -> dict[str, Any]:
    return {"id": case_id, "kcal": kcal, "kcal_error": error, **rules}


def test_a_vague_case_passes_anywhere_in_its_range() -> None:
    rules = case_rules(VAGUE)
    assert passed(result("pasta", 634, 0.28, **rules))
    assert passed(result("pasta", 450, 0.09, **rules))
    assert not passed(result("pasta", 991, 1.0, **rules))
    assert not passed(result("pasta", 449, 0.09, **rules))


def test_an_exact_case_still_uses_its_tolerance() -> None:
    rules = case_rules(EXACT)
    assert rules["kcal_range"] is None
    assert passed(result("eggs", 300, 0.2, **rules))
    assert not passed(result("eggs", 400, 0.35, **rules))


def test_a_stored_result_is_rescored_under_todays_rules() -> None:
    old = result("pasta", 634, 0.28, tolerance=0.25)
    assert not passed(old)
    assert passed(rescored(old, {"pasta": VAGUE}))


def test_a_changed_rule_is_not_a_regression() -> None:
    # The baseline missed pasta under the old tolerance; under the range both runs pass.
    baseline = {"results": [result("pasta", 640, 0.29, tolerance=0.25)]}
    now = CaseResult(
        id="pasta",
        kind="text",
        expected_kcal=495,
        expected_protein_g=23,
        kcal=620,
        protein_g=25,
        kcal_error=0.25,
        protein_error=0.09,
        error_code=None,
        input_tokens=0,
        output_tokens=0,
        **case_rules(VAGUE),
    )
    assert not regressed([now], baseline, {"pasta": VAGUE})


def test_vague_cases_must_have_a_range() -> None:
    assert unranged_vague_cases([VAGUE, EXACT, {"id": "nuts", "vague": True}]) == ["nuts"]


def test_the_current_prompt_is_its_own_baseline() -> None:
    baseline = find_baseline("food_scan.v2")
    assert baseline is not None
    assert baseline["prompt_version"] == "food_scan.v2"
    earlier = find_baseline("food_scan.v3")
    assert earlier is not None
    assert earlier["prompt_version"] == "food_scan.v2"
