import logging
import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from backend.clients import lifespan
from backend.errors import AppError
from backend.food_scan.router import router as food_scan_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
log = logging.getLogger(__name__)

# Interactive docs only where asked for (local dev), never public in production.
SHOW_DOCS = os.environ.get("ENABLE_API_DOCS") == "1"

# Routes carry the full /api/py prefix: Vercel and the dev rewrite pass the original path through.
app = FastAPI(
    title="Health API",
    docs_url="/api/py/docs" if SHOW_DOCS else None,
    openapi_url="/api/py/openapi.json" if SHOW_DOCS else None,
    redoc_url=None,
    lifespan=lifespan,
)
app.include_router(food_scan_router, prefix="/api/py")


@app.get("/api/py/health")
def health() -> dict[str, str]:
    """Unauthenticated. The scan screens also call it on open, to warm a cold function."""
    return {"status": "ok"}


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, error: AppError) -> JSONResponse:
    return JSONResponse({"code": error.code, "message": error.message}, status_code=error.status)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, error: RequestValidationError
) -> JSONResponse:
    # Where and what kind only: the failing input may be the user's meal text.
    problems = [{"loc": e["loc"], "type": e["type"]} for e in error.errors()]
    log.info("request_validation_failed: %s", problems)
    return JSONResponse(
        {"code": "bad_input", "message": "That request isn't valid."}, status_code=400
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(_request: Request, error: Exception) -> JSONResponse:
    log.exception("unexpected_error", exc_info=error)
    return JSONResponse(
        {"code": "server_error", "message": "Something went wrong. Try again."}, status_code=500
    )
