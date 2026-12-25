from starlette.applications import Starlette
from starlette.responses import PlainTextResponse
from starlette.routing import Route
from starlette.testclient import TestClient

from app.middleware.rate_limit import RateLimitMiddleware


def _build_app(max_requests: int) -> Starlette:
    async def ping(request):
        return PlainTextResponse("ok")

    app = Starlette(routes=[Route("/ping", ping)])
    app.add_middleware(RateLimitMiddleware, max_requests=max_requests, window_seconds=60.0)
    return app


def test_requests_under_the_limit_pass_through():
    client = TestClient(_build_app(max_requests=5))
    for _ in range(5):
        response = client.get("/ping")
        assert response.status_code == 200


def test_requests_over_the_limit_are_rejected_with_429():
    client = TestClient(_build_app(max_requests=5))
    for _ in range(5):
        client.get("/ping")
    response = client.get("/ping")
    assert response.status_code == 429


def test_peer_controls_bucket_even_with_forwarding_headers():
    app = _build_app(max_requests=1)
    first = TestClient(app, client=("192.0.2.1", 8000))
    second = TestClient(app, client=("192.0.2.2", 8000))
    assert first.get("/ping").status_code == 200
    for header in ("X-Real-IP", "X-Forwarded-For", "Forwarded"):
        response = first.get("/ping", headers={header: "192.0.2.3"})
        assert response.status_code == 429
        assert int(response.headers["Retry-After"]) > 0
    assert second.get("/ping").status_code == 200


def test_expired_peer_buckets_are_reclaimed(monkeypatch):
    from types import SimpleNamespace

    from app.middleware import rate_limit

    now = 1
    monkeypatch.setattr(rate_limit, "time", SimpleNamespace(monotonic=lambda: now))
    app = _build_app(max_requests=1)
    client = TestClient(app)
    assert client.get("/ping").status_code == 200
    assert client.get("/ping").status_code == 429
    now += 60
    assert client.get("/ping").status_code == 200


def test_authenticated_buckets_and_legacy_isolation(monkeypatch):
    import hashlib
    import hmac
    from types import SimpleNamespace

    from app.middleware import rate_limit

    now = 1700000000
    monkeypatch.setattr(
        rate_limit, "time", SimpleNamespace(monotonic=lambda: now, time=lambda: now)
    )
    key = "a" * 64
    path = "/analytics?symbol=SOL-USD&limit=30"

    def signed(visitor, nonce):
        def mac(x):
            return hmac.new(key.encode(), x.encode(), hashlib.sha256).hexdigest()

        prefix = f"{now}.{nonce * 32}." + mac("visitor:" + visitor)
        return prefix + "." + mac(prefix + "\nGET\n" + path)

    def client(legacy):
        app = _build_app(10)
        app.add_route("/analytics", lambda request: PlainTextResponse("ok"))
        app.add_middleware(
            RateLimitMiddleware, max_requests=1, signing_key=key, allow_legacy=legacy
        )
        return TestClient(app)

    http = client(False)
    header = "x-glacier-request"
    one = signed("192.0.2.1", "b")
    assert one.endswith("8c6a1011b1712ad1b54852f60b338000bd094b604a07deffe610bdc0c7211e92")
    assert http.get(path, headers={"X-Real-IP": "192.0.2.1"}).status_code == 403
    assert http.get(path, headers=[(header, one), (header, one)]).status_code == 403
    assert http.get(path + "0", headers={header: one}).status_code == 403
    assert http.get(path, headers={header: one}).status_code == 200
    assert http.get(path, headers={header: one}).status_code == 403
    second = signed("192.0.2.1", "c")
    assert (
        http.get(path, headers={header: second, "X-Forwarded-For": "192.0.2.3"}).status_code == 429
    )
    other = signed("192.0.2.2", "d")
    assert http.get(path, headers={header: other}).status_code == 200
    compat = client(True)
    assert compat.get(path).status_code == 200
    assert compat.get(path, headers={"X-Forwarded-For": "192.0.2.4"}).status_code == 429
    assert compat.get(path, headers={header: one}).status_code == 200
    now += 61
    assert http.get(path, headers={header: one}).status_code == 403
    assert http.get(path, headers={header: signed("192.0.2.1", "e")}).status_code == 200
