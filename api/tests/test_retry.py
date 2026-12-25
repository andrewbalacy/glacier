import httpx
import pytest

from app.ingestion.retry import retry_async, summarize_fetch_error


async def test_succeeds_on_first_try():
    calls = []

    async def fn():
        calls.append(1)
        return "ok"

    assert await retry_async(fn, attempts=3, base_delay=0) == "ok"
    assert len(calls) == 1


async def test_retries_then_succeeds():
    attempts_made = []

    async def fn():
        attempts_made.append(1)
        if len(attempts_made) < 2:
            raise ValueError("transient")
        return "recovered"

    assert await retry_async(fn, attempts=3, base_delay=0) == "recovered"
    assert len(attempts_made) == 2


async def test_raises_last_error_after_exhausting_attempts():
    async def fn():
        raise ValueError("permanent")

    with pytest.raises(ValueError, match="permanent"):
        await retry_async(fn, attempts=3, base_delay=0)


def test_summarize_fetch_error_keeps_http_status_but_drops_the_url():
    # The request URL/query string is exactly the kind of upstream detail
    # that must not reach data_fetch_log.error, which /health/ingestion
    # serves publicly and unauthenticated.
    request = httpx.Request("GET", "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440")
    response = httpx.Response(522, request=request)
    exc = httpx.HTTPStatusError("upstream had a bad day", request=request, response=response)

    summary = summarize_fetch_error(exc)

    assert summary == "HTTPStatusError (upstream status 522)"
    assert "kraken.com" not in summary
    assert "XBTUSD" not in summary
    assert "bad day" not in summary


def test_summarize_fetch_error_falls_back_to_exception_type_name():
    exc = ValueError("some internal detail that should not become public")

    summary = summarize_fetch_error(exc)

    assert summary == "ValueError"
    assert "internal detail" not in summary


async def test_retry_logs_do_not_include_exception_message(caplog):
    async def fail():
        raise ValueError("private-marker")

    with pytest.raises(ValueError):
        await retry_async(fail, attempts=2, base_delay=0)
    assert "private-marker" not in caplog.text
    assert "ValueError" in caplog.text
