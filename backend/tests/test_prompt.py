import pytest

from backend.food_scan.prompt import CURRENT_VERSION, load_prompt, parse_prompt


def test_current_prompt_loads_with_its_settings() -> None:
    prompt = load_prompt(CURRENT_VERSION)
    assert prompt.version == CURRENT_VERSION
    assert prompt.model.startswith("claude-haiku")
    assert prompt.max_tokens > 0
    # Haiku 5.5 caches prompts of 512 tokens or more; ~4 characters per token.
    assert len(prompt.system) > 4 * 600
    assert "---" not in prompt.system.splitlines()[0]


def test_parse_prompt_reads_front_matter() -> None:
    prompt = parse_prompt("---\nversion: x.v2\nmodel: m\neffort: low\nmax_tokens: 10\n---\nBody\n")
    assert (prompt.version, prompt.model, prompt.effort, prompt.max_tokens) == (
        "x.v2",
        "m",
        "low",
        10,
    )
    assert prompt.system == "Body"


def test_missing_prompt_file_fails_loudly() -> None:
    with pytest.raises(FileNotFoundError):
        load_prompt("food_scan.v999")
