import logging
import ssl
from functools import lru_cache

from fastapi import HTTPException
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


def connection_options(settings: Settings) -> dict:
    if not settings.hosted:
        return {}
    url = make_url(settings.sqlalchemy_url)
    if (
        url.drivername != "postgresql+asyncpg"
        or not (url.host or "").endswith(".pooler.supabase.com")
        or url.port != 5432
        or not (url.username or "").startswith("glacier_runtime.")
        or not settings.database_ca_pem
        or url.query
    ):
        raise ValueError("Invalid hosted database configuration")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_verify_locations(cadata=settings.database_ca_pem)
    return {"ssl": context}


@lru_cache
def get_engine() -> AsyncEngine:
    settings = get_settings()
    try:
        return create_async_engine(
            settings.sqlalchemy_url,
            pool_pre_ping=True,
            pool_size=5,
            connect_args=connection_options(settings),
        )
    except (ArgumentError, ValueError, ssl.SSLError):
        # SQLAlchemy's ArgumentError embeds the raw DSN — including the
        # password — in its message. Never let that reach a logger or an
        # unhandled-exception path; this is the exact mechanism behind a
        # prior credential leak.
        logger.error("Invalid database URL or TLS configuration")
        raise RuntimeError("DATABASE_URL could not be parsed") from None


def require_engine() -> AsyncEngine:
    """FastAPI dependency: 503 (not an unhandled 500) when no database
    is configured, so routes degrade to a clean error state rather than
    crashing — matches the required loading/error/empty-state coverage."""
    settings = get_settings()
    if not settings.database_url:
        raise HTTPException(
            status_code=503, detail="Market data service unavailable: no database configured"
        )
    return get_engine()
