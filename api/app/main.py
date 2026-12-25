import logging
import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.db.engine import get_engine
from app.ingestion.scheduler import start_scheduler
from app.middleware.rate_limit import RateLimitMiddleware
from app.routers import analytics, depth, health, markets, ohlcv

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    scheduler = None
    if settings.hosted:
        try:
            async with get_engine().connect() as conn:
                valid = await conn.exec_driver_sql(
                    "select current_user='glacier_runtime' and not rolbypassrls "
                    "and not rolsuper from pg_roles where rolname=current_user"
                )
                if not valid.scalar_one():
                    raise RuntimeError
        except Exception:
            raise RuntimeError("Hosted database preflight failed") from None
    if settings.database_url:
        scheduler = start_scheduler(settings.ingestion_poll_seconds)
        logger.info("ingestion scheduler started (every %ss)", settings.ingestion_poll_seconds)
    else:
        logger.warning("DATABASE_URL not set — ingestion scheduler not started")

    yield

    if scheduler is not None:
        scheduler.shutdown(wait=False)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Glacier API", version="0.2.0", lifespan=lifespan)

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, exc: RequestValidationError):
        return JSONResponse({"detail": "Invalid request parameters"}, status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        detail = {404: "Resource not found", 503: "Market service unavailable"}
        return JSONResponse(
            {"detail": detail.get(exc.status_code, "Request failed")},
            status_code=exc.status_code,
            headers=exc.headers,
        )

    key = settings.glacier_request_key
    if (settings.hosted or key) and not re.fullmatch(r"[a-f0-9]{64}", key or ""):
        raise RuntimeError("A valid server request key is required")
    app.add_middleware(
        RateLimitMiddleware, signing_key=key, allow_legacy=settings.allow_legacy_reads
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            origin
            for origin in (settings.web_origin, settings.web_origin_alias)
            if origin and origin != "*"
        ],
        allow_methods=["GET"],
        allow_headers=["Accept"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.error("API request failed (%s)", type(exc).__name__)
            response = JSONResponse({"detail": "Market service unavailable"}, status_code=500)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Content-Security-Policy"] = "frame-ancestors 'none'; base-uri 'self'"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    app.include_router(health.router)
    app.include_router(markets.router)
    app.include_router(ohlcv.router)
    app.include_router(depth.router)
    app.include_router(analytics.router)

    return app


app = create_app()
