"""Regression coverage for the credential-sanitization fix in
app/ingestion/scheduler.py — any exception from the ingestion body
(most realistically a DB driver/connection failure, which can embed the
DSN) must be logged by type name only, never by its message, so a
secret-bearing exception string can't reach Railway's logs via
APScheduler's own default exception logging."""

from contextlib import asynccontextmanager

from app.ingestion import scheduler as scheduler_module

SECRET_MARKER = "SECRETPW123SHOULDNOTLEAK"


class _ExplodingDbError(Exception):
    pass


@asynccontextmanager
async def _fake_lock_guard(engine, owner):
    # Bypasses the real DB-backed lock (app/ingestion/lock.py) — this
    # test is about log sanitization, not lock acquisition, and the
    # real lock requires a live database the test suite doesn't have.
    yield


async def test_ingestion_cycle_failure_logs_only_the_exception_type(monkeypatch, caplog):
    monkeypatch.setattr(scheduler_module, "get_engine", lambda: object())
    monkeypatch.setattr(scheduler_module, "ingestion_lock_guard", _fake_lock_guard)

    async def _boom(engine, provider):
        raise _ExplodingDbError(f"connection failed: postgresql://user:{SECRET_MARKER}@host/db")

    monkeypatch.setattr(scheduler_module, "ingest_provider", _boom)

    result = await scheduler_module.run_ingestion_once()

    assert result is None  # swallowed, not re-raised — next poll cycle still runs
    assert SECRET_MARKER not in caplog.text
    assert "_ExplodingDbError" in caplog.text


async def test_ingestion_cycle_failure_does_not_propagate(monkeypatch):
    # A raised (not swallowed) exception here would reach APScheduler's
    # own default executor logging, which logs the full exception via
    # logger.exception — exactly the path this fix exists to avoid.
    monkeypatch.setattr(scheduler_module, "get_engine", lambda: object())
    monkeypatch.setattr(scheduler_module, "ingestion_lock_guard", _fake_lock_guard)

    async def _boom(engine, provider):
        raise _ExplodingDbError("anything")

    monkeypatch.setattr(scheduler_module, "ingest_provider", _boom)

    # Should not raise.
    await scheduler_module.run_ingestion_once()
