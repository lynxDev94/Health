from dataclasses import dataclass
from functools import cache
from pathlib import Path

PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"
CURRENT_VERSION = "food_scan.v2"


@dataclass(frozen=True)
class Prompt:
    version: str
    model: str
    effort: str
    max_tokens: int
    system: str


def parse_prompt(text: str) -> Prompt:
    """A prompt file is `---` front matter (`key: value` lines), `---`, then the system prompt."""
    _, header, body = text.split("---\n", 2)
    meta: dict[str, str] = {}
    for line in header.strip().splitlines():
        key, _, value = line.partition(":")
        meta[key.strip()] = value.strip()
    return Prompt(
        version=meta["version"],
        model=meta["model"],
        effort=meta["effort"],
        max_tokens=int(meta["max_tokens"]),
        system=body.strip(),
    )


@cache
def load_prompt(version: str = CURRENT_VERSION) -> Prompt:
    prompt = parse_prompt((PROMPTS_DIR / f"{version}.md").read_text(encoding="utf-8"))
    if prompt.version != version:
        raise ValueError(f"{version}.md declares version {prompt.version}")
    return prompt
