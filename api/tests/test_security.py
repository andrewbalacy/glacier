from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app


def test_header_and_cors_policy():
    client = TestClient(create_app())
    origin = get_settings().web_origin
    response = client.get("/health", headers={"Origin": origin})
    assert response.headers["access-control-allow-origin"] == origin
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "no-store"
    denied = client.options(
        "/health",
        headers={"Origin": "https://untrusted.invalid", "Access-Control-Request-Method": "GET"},
    )
    assert denied.status_code == 400
    assert "access-control-allow-origin" not in denied.headers
    denied = client.options(
        "/health", headers={"Origin": origin, "Access-Control-Request-Method": "POST"}
    )
    assert denied.status_code == 400


def test_error_responses_omit_raw_details(caplog):
    app = create_app()

    @app.get("/check")
    async def check(n: int):
        if n:
            raise HTTPException(status_code=404, detail="sensitive-marker")
        raise RuntimeError("sensitive-marker")

    client = TestClient(app)
    for value, status in [("sensitive-marker", 422), ("1", 404), ("0", 500)]:
        response = client.get("/check", params={"n": value})
        assert response.status_code == status
        assert "sensitive-marker" not in response.text
        assert response.headers["x-content-type-options"] == "nosniff"
    assert all("sensitive-marker" not in r.message for r in caplog.records if r.name == "app.main")


def test_canonical_and_legacy_origins(monkeypatch):
    canonical = "https://glacier-markets.vercel.app"
    legacy = "https://kalibur-hazel.vercel.app"
    settings = get_settings()
    monkeypatch.setattr(settings, "web_origin", canonical)
    monkeypatch.setattr(settings, "web_origin_alias", legacy)
    client = TestClient(create_app())
    for origin in (canonical, legacy, canonical + ".invalid", "https://other.vercel.app"):
        response = client.options(
            "/markets", headers={"Origin": origin, "Access-Control-Request-Method": "GET"}
        )
        if origin in (canonical, legacy):
            assert response.status_code == 200
            assert response.headers["access-control-allow-origin"] == origin
        else:
            assert response.status_code == 400
            assert "access-control-allow-origin" not in response.headers
