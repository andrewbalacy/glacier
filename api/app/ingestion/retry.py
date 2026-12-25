import asyncio
import logging
from typing import Awaitable, Callable, TypeVar

import httpx

logger = logging.getLogger(__name__)

T = TypeVar("T")


def summarize_fetch_error(exc: Exception) -> str:
    """Keep raw URLs, response bodies and credentials out of logs and storage."""
    if isinstance(exc, httpx.HTTPStatusError):
        return f"HTTPStatusError (upstream status {exc.response.status_code})"
    return type(exc).__name__


async def retry_async(
    fn: Callable[[], Awaitable[T]],
    *,
    attempts: int = 3,
    base_delay: float = 1.0,
) -> T:
    last_exc: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            return await fn()
        except (
            Exception
        ) as exc:  # noqa: BLE001 — retried generically, caller logs the final failure
            last_exc = exc
            if attempt == attempts:
                break
            delay = base_delay * (2 ** (attempt - 1))
            logger.warning(
                "attempt %s/%s failed (%s) — retrying in %.1fs",
                attempt,
                attempts,
                summarize_fetch_error(exc),
                delay,
            )
            await asyncio.sleep(delay)

    assert last_exc is not None
    raise last_exc
