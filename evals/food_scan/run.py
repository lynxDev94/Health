"""Food-scan eval: runs every labelled case through the real model and scores the totals.

    uv run --env-file .env.local python -m evals.food_scan.run [--prompt food_scan.v1]

Calls Claude (costs a little); never runs in the normal test suite.
"""

import argparse
import asyncio
import json
import os
import statistics
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from backend.clients import new_claude_client, scanner_for
from backend.food_scan.claude import FoodScanner, ScanFailed, ScanInput
from backend.food_scan.prompt import CURRENT_VERSION, load_prompt
from backend.food_scan.router import sniff_image_type
from backend.food_scan.rules import to_response_item

HERE = Path(__file__).parent
CASES = HERE / "cases.json"
RESULTS = HERE / "results"
# A case passes when kcal is within its tolerance of the truth: 20 % unless the case sets its
# own. Vague portions ("a bowl", "a handful") set expected_kcal_range [min, max] instead: one
# exact number for an unweighed plate is itself a guess.
DEFAULT_TOLERANCE = 0.20
MAX_DROP = 0.10  # fail when the pass share drops more than 10 points against the baseline


@dataclass(frozen=True)
class CaseResult:
    id: str
    kind: str
    expected_kcal: float
    expected_protein_g: float
    kcal: float | None
    protein_g: float | None
    kcal_error: float | None  # absolute relative error, 0.1 = 10 %
    protein_error: float | None
    tolerance: float
    kcal_range: tuple[float, float] | None  # vague cases: pass anywhere in [min, max]
    error_code: str | None
    input_tokens: int
    output_tokens: int


def passed(result: dict[str, Any]) -> bool:
    """Works on stored results too; older ones have no tolerance and used the default."""
    kcal_range = result.get("kcal_range")
    if kcal_range:
        kcal = result.get("kcal")
        return kcal is not None and kcal_range[0] <= kcal <= kcal_range[1]
    error = result.get("kcal_error")
    return error is not None and error <= result.get("tolerance", DEFAULT_TOLERANCE)


def case_rules(case: dict[str, Any]) -> dict[str, Any]:
    """How a case is scored: its tolerance, or its kcal range when it has one."""
    kcal_range = case.get("expected_kcal_range")
    return {
        "tolerance": case.get("tolerance", DEFAULT_TOLERANCE),
        "kcal_range": tuple(kcal_range) if kcal_range else None,
    }


def unranged_vague_cases(cases: list[dict[str, Any]]) -> list[str]:
    """Vague cases are scored by a range only; one without a range is a mistake in the file."""
    return [c["id"] for c in cases if c.get("vague") and not c.get("expected_kcal_range")]


def rescored(result: dict[str, Any], cases_by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """A stored result under today's rules for its case, so both runs are scored alike."""
    case = cases_by_id.get(result["id"])
    return {**result, **case_rules(case)} if case else result


def relative_error(actual: float, expected: float) -> float:
    return abs(actual - expected) / expected if expected else abs(actual)


def scan_input(case: dict[str, Any]) -> ScanInput | None:
    if case["kind"] == "text":
        return ScanInput(kind="text", text=case["text"], hint=case.get("hint"))
    path = HERE / "images" / case["image"]
    if not path.exists():
        return None
    data = path.read_bytes()
    media_type = sniff_image_type(data)
    if media_type is None:
        raise ValueError(f"{path.name} is not a JPEG, PNG or WebP")
    return ScanInput(kind=case["kind"], image=data, media_type=media_type, hint=case.get("hint"))


async def run_case(scanner: FoodScanner, case: dict[str, Any], version: str) -> CaseResult | None:
    expected = case.get("expected")
    item_input = scan_input(case)
    if expected is None or item_input is None:
        print(f"  skip {case['id']}: no image or no expected values yet", file=sys.stderr)
        return None

    base = {
        **case_rules(case),
        "id": case["id"],
        "kind": case["kind"],
        "expected_kcal": expected["kcal"],
        "expected_protein_g": expected["protein_g"],
    }
    try:
        outcome = await scanner.scan(item_input, load_prompt(version))
    except ScanFailed as error:
        return CaseResult(
            **base,
            kcal=None,
            protein_g=None,
            kcal_error=None,
            protein_error=None,
            error_code=error.code,
            input_tokens=error.usage.input + error.usage.cache_read + error.usage.cache_write,
            output_tokens=error.usage.output,
        )

    items = [to_response_item(item) for item in outcome.result.items]
    kcal = sum(item.per100.kcal * item.grams / 100 for item in items)
    protein = sum(item.per100.protein * item.grams / 100 for item in items)
    return CaseResult(
        **base,
        kcal=round(kcal, 1),
        protein_g=round(protein, 1),
        kcal_error=round(relative_error(kcal, expected["kcal"]), 3),
        protein_error=round(relative_error(protein, expected["protein_g"]), 3),
        error_code=None,
        input_tokens=outcome.usage.input + outcome.usage.cache_read + outcome.usage.cache_write,
        output_tokens=outcome.usage.output,
    )


def summarise(results: list[CaseResult]) -> dict[str, Any]:
    scored = [r for r in results if r.kcal_error is not None and r.protein_error is not None]
    kcal_errors = [r.kcal_error for r in scored if r.kcal_error is not None]
    protein_errors = [r.protein_error for r in scored if r.protein_error is not None]
    return {
        "cases": len(results),
        "failed": len(results) - len(scored),
        "median_kcal_error": round(statistics.median(kcal_errors), 3) if kcal_errors else None,
        "median_protein_error": (
            round(statistics.median(protein_errors), 3) if protein_errors else None
        ),
        # A failed call counts as a miss.
        "kcal_pass_rate": pass_rate([asdict(r) for r in results]),
        "input_tokens": sum(r.input_tokens for r in results),
        "output_tokens": sum(r.output_tokens for r in results),
    }


def pass_rate(results: list[dict[str, Any]]) -> float | None:
    if not results:
        return None
    return round(sum(passed(r) for r in results) / len(results), 3)


def version_number(path: Path) -> int:
    """food_scan.v10 sorts after food_scan.v9 (a plain string sort would not)."""
    _, _, number = path.stem.rpartition(".v")
    return int(number) if number.isdigit() else -1


def find_baseline(version: str) -> dict[str, Any] | None:
    """This version's committed run; for a new version, the newest earlier one."""
    own = RESULTS / f"{version}.json"
    if own.exists():
        chosen = own
    else:
        earlier = [
            f
            for f in sorted(RESULTS.glob("*.json"), key=version_number)
            if version_number(f) < version_number(own)
        ]
        if not earlier:
            return None
        chosen = earlier[-1]
    baseline: dict[str, Any] = json.loads(chosen.read_text(encoding="utf-8"))
    return baseline


def percent(value: float | None) -> str:
    return "-" if value is None else f"{value * 100:.0f} %"


def allowed(r: CaseResult) -> str:
    if r.kcal_range:
        return f"{r.kcal_range[0]:.0f} to {r.kcal_range[1]:.0f} kcal"
    return f"±{percent(r.tolerance)}"


def report(
    version: str,
    results: list[CaseResult],
    summary: dict[str, Any],
    baseline: dict[str, Any] | None,
) -> str:
    lines = [
        f"## Food-scan eval: {version}",
        "",
        "| Case | Kind | Expected kcal | Got kcal | kcal error | Allowed | Pass | Protein error "
        "| Error |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in results:
        lines.append(
            f"| {r.id} | {r.kind} | {r.expected_kcal:.0f} | "
            f"{'-' if r.kcal is None else f'{r.kcal:.0f}'} | {percent(r.kcal_error)} | "
            f"{allowed(r)} | {'yes' if passed(asdict(r)) else 'no'} | "
            f"{percent(r.protein_error)} | {r.error_code or ''} |"
        )
    lines += ["", "| Metric | This run | Baseline |", "|---|---|---|"]
    base = (baseline or {}).get("summary", {})
    label = (baseline or {}).get("prompt_version", "none")
    for key in ("median_kcal_error", "median_protein_error", "kcal_pass_rate"):
        before = base.get(key, base.get("kcal_within_20") if key == "kcal_pass_rate" else None)
        lines.append(f"| {key} | {percent(summary[key])} | {percent(before)} |")
    lines.append(f"| failed calls | {summary['failed']} | {base.get('failed', '-')} |")
    lines += [
        "",
        f"Baseline: {label}. Tokens: {summary['input_tokens']} in, {summary['output_tokens']} out.",
    ]
    return "\n".join(lines)


def regressed(
    results: list[CaseResult],
    baseline: dict[str, Any] | None,
    cases_by_id: dict[str, dict[str, Any]],
) -> bool:
    """Compares only the cases both runs have, so adding cases never reads as a drop. The
    baseline is scored under today's case rules, so a changed rule doesn't read as one."""
    if not baseline:
        return False
    before_by_id = {r["id"]: r for r in baseline.get("results", [])}
    now = [asdict(r) for r in results if r.id in before_by_id]
    before = [rescored(before_by_id[r["id"]], cases_by_id) for r in now]
    now_rate, before_rate = pass_rate(now), pass_rate(before)
    return now_rate is not None and before_rate is not None and now_rate < before_rate - MAX_DROP


async def run_all(cases: list[dict[str, Any]], version: str) -> list[CaseResult]:
    async with new_claude_client() as claude:
        scanner = scanner_for(claude)
        results = await asyncio.gather(*(run_case(scanner, c, version) for c in cases))
    return [r for r in results if r]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prompt", default=CURRENT_VERSION)
    args = parser.parse_args()
    version: str = args.prompt

    cases: list[dict[str, Any]] = json.loads(CASES.read_text(encoding="utf-8"))["cases"]
    if missing := unranged_vague_cases(cases):
        print(f"Vague cases need expected_kcal_range: {', '.join(missing)}", file=sys.stderr)
        return 1
    baseline = find_baseline(version)
    results = asyncio.run(run_all(cases, version))
    summary = summarise(results)

    text = report(version, results, summary, baseline)
    print(text)
    if step_summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(step_summary, "a", encoding="utf-8") as file:
            file.write(text + "\n")

    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"{version}.json").write_text(
        json.dumps(
            {
                "prompt_version": version,
                "model": load_prompt(version).model,
                "summary": summary,
                "results": [asdict(r) for r in results],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    if regressed(results, baseline, {c["id"]: c for c in cases}):
        print(
            "Pass rate on the shared cases dropped more than 10 points against the baseline.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
