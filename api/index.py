# Vercel entry point: every /api/py/* request is rewritten here (next.config.ts).
from backend.main import app

__all__ = ["app"]
