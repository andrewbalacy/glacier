"""Regression coverage for the credential-sanitization fix in
app/db/engine.py — a malformed DATABASE_URL must never let the raw
SQLAlchemy ArgumentError (which embeds the full DSN, credentials
included) escape to a logger or caller."""

import pytest

from app.config import get_settings
from app.db import engine as engine_module

SECRET_MARKER = "SECRETPW123SHOULDNOTLEAK"


@pytest.fixture(autouse=True)
def _clear_caches(monkeypatch):
    get_settings.cache_clear()
    engine_module.get_engine.cache_clear()
    yield
    get_settings.cache_clear()
    engine_module.get_engine.cache_clear()


def test_malformed_database_url_raises_sanitized_error(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"totally not a url {SECRET_MARKER}")

    with pytest.raises(RuntimeError) as exc_info:
        engine_module.get_engine()

    assert SECRET_MARKER not in str(exc_info.value)
    # `raise ... from None` must actually suppress the original
    # ArgumentError's context — otherwise the secret-bearing exception
    # is still reachable via __context__ even though __cause__ is None,
    # and a traceback/logger downstream would still print it.
    assert exc_info.value.__cause__ is None
    assert exc_info.value.__suppress_context__ is True


def test_malformed_database_url_does_not_leak_via_exception_chain(monkeypatch, caplog):
    monkeypatch.setenv("DATABASE_URL", f"totally not a url {SECRET_MARKER}")

    with pytest.raises(RuntimeError):
        engine_module.get_engine()

    assert SECRET_MARKER not in caplog.text


def test_hosted_connection_fails_closed():
    import ssl

    import certifi

    from app.config import Settings

    url = "postgresql://glacier_runtime.test@db.pooler.supabase.com:5432/postgres"

    def options(dsn, pem=None):
        return engine_module.connection_options(
            Settings(
                _env_file=None,
                railway_environment="production",
                database_url=dsn,
                database_ca_pem=pem,
            )
        )

    for dsn in [
        url,
        url + "?ssl=disable",
        url.replace("glacier_runtime", "postgres"),
        url.replace(".pooler.supabase.com", ".invalid"),
    ]:
        with pytest.raises(ValueError):
            options(dsn)
    with pytest.raises(ssl.SSLError):
        options(url, "bad certificate")
    cert = ssl.create_default_context(cafile=certifi.where()).get_ca_certs(binary_form=True)[0]
    context = options(url, ssl.DER_cert_to_PEM_cert(cert))["ssl"]
    assert context.verify_mode == ssl.CERT_REQUIRED
    assert context.check_hostname
