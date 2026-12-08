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
WITHIN = 0.20  # a case "passes" when kcal is within 20 % of the weighed truth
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
    error_code: str | None
    input_tokens: int
    output_tokens: int


def relative_error(actual: float, expected: float) -> float:
    return abs(actual - expected) / expected if expected else abs(actual)


def scan_input(case: dict[str, Any]) -> ScanInput | None:
    if case["kind"] == "text":
        return ScanInput(kind="text", text=case["text"])
    path = HERE / "images" / case["image"]
    if not path.exists():
        return None
    data = path.read_bytes()
    media_type = sniff_image_type(data)
    if media_type is None:
        raise ValueError(f"{path.name} is not a JPEG, PNG or WebP")
    return ScanInput(kind=case["kind"], image=data, media_type=media_type)


async def run_case(scanner: FoodScanner, case: dict[str, Any], version: str) -> CaseResult | None:
    expected = case.get("expected")
    item_input = scan_input(case)
    if expected is None or item_input is None:
        print(f"  skip {case['id']}: no image or no expected values yet", file=sys.stderr)
        return None

    base = {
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
        "kcal_within_20": round(sum(e <= WITHIN for e in kcal_errors) / len(results), 3)
        if results
        else None,
        "input_tokens": sum(r.input_tokens for r in results),
        "output_tokens": sum(r.output_tokens for r in results),
    }


def version_number(path: Path) -> int:
    """food_scan.v10 sorts after food_scan.v9 (a plain string sort would not)."""
    _, _, number = path.stem.rpartition(".v")
    return int(number) if number.isdigit() else -1


def find_baseline(version: str) -> dict[str, Any] | None:
    """The newest result of another prompt version, else this version's committed run."""
    files = sorted(RESULTS.glob("*.json"), key=version_number)
    others = [f for f in files if f.stem != version]
    chosen = others[-1] if others else RESULTS / f"{version}.json"
    if not chosen.exists():
        return None
    baseline: dict[str, Any] = json.loads(chosen.read_text(encoding="utf-8"))
    return baseline


def percent(value: float | None) -> str:
    return "-" if value is None else f"{value * 100:.0f} %"


def report(
    version: str,
    results: list[CaseResult],
    summary: dict[str, Any],
    baseline: dict[str, Any] | None,
) -> str:
    lines = [
        f"## Food-scan eval: {version}",
        "",
        "| Case | Kind | Expected kcal | Got kcal | kcal error | Protein error | Error |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        lines.append(
            f"| {r.id} | {r.kind} | {r.expected_kcal:.0f} | "
            f"{'-' if r.kcal is None else f'{r.kcal:.0f}'} | {percent(r.kcal_error)} | "
            f"{percent(r.protein_error)} | {r.error_code or ''} |"
        )
    lines += ["", "| Metric | This run | Baseline |", "|---|---|---|"]
    base = (baseline or {}).get("summary", {})
    label = (baseline or {}).get("prompt_version", "none")
    for key in ("median_kcal_error", "median_protein_error", "kcal_within_20"):
        lines.append(f"| {key} | {percent(summary[key])} | {percent(base.get(key))} |")
    lines.append(f"| failed calls | {summary['failed']} | {base.get('failed', '-')} |")
    lines += [
        "",
        f"Baseline: {label}. Tokens: {summary['input_tokens']} in, {summary['output_tokens']} out.",
    ]
    return "\n".join(lines)


def regressed(summary: dict[str, Any], baseline: dict[str, Any] | None) -> bool:
    if not baseline:
        return False
    before = baseline.get("summary", {}).get("kcal_within_20")
    now = summary.get("kcal_within_20")
    return before is not None and now is not None and now < before - MAX_DROP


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
    if regressed(summary, baseline):
        print("Accuracy dropped more than 10 points against the baseline.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
