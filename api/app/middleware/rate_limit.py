import hashlib
import hmac
import re
import time
from collections import defaultdict, deque

from starlette.applications import Starlette
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

_TOKEN = re.compile(r"([0-9]{10})\.([0-9a-f]{32})\.([0-9a-f]{64})\.([0-9a-f]{64})")


class RateLimitMiddleware(BaseHTTPMiddleware):
    """One process. Vercel signs opaque visitor buckets. Ignore inbound IP headers."""

    def __init__(
        self,
        app: Starlette,
        max_requests: int = 600,
        window_seconds: float = 60.0,
        signing_key: str | None = None,
        allow_legacy: bool = False,
    ):
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._key = signing_key.encode() if signing_key else None
        self._allow_legacy = allow_legacy
        self._hits: dict[str, deque[tuple[float, str]]] = defaultdict(deque)
        self._sweep_at = time.monotonic() + window_seconds

    def _identity(self, request: Request) -> tuple[str, str] | None:
        if not self._key:
            return (request.client.host if request.client else "unknown", "")
        tokens = request.headers.getlist("x-glacier-request")
        if not tokens and self._allow_legacy:
            return ("legacy", "")
        match = _TOKEN.fullmatch(tokens[0]) if len(tokens) == 1 else None
        if match is None or request.method != "GET":
            return None
        stamp, nonce, visitor, supplied = match.groups()
        if abs(time.time() - int(stamp)) > 15:
            return None
        target = request.scope["raw_path"]
        if query := request.scope["query_string"]:
            target += b"?" + query
        message = f"{stamp}.{nonce}.{visitor}\nGET\n".encode() + target
        expected = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(supplied, expected):
            return None
        return visitor, nonce

    async def dispatch(self, request: Request, call_next):
        if request.url.path == "/health" and request.method == "GET":
            return await call_next(request)
        identity = self._identity(request)
        if identity is None:
            return JSONResponse({"detail": "Request denied"}, status_code=403)
        bucket, nonce = identity
        now = time.monotonic()
        if now >= self._sweep_at:
            for key, entries in list(self._hits.items()):
                if not entries or now - entries[-1][0] >= self.window_seconds:
                    del self._hits[key]
            self._sweep_at = now + self.window_seconds
        hits = self._hits[bucket]
        while hits and now - hits[0][0] >= self.window_seconds:
            hits.popleft()
        if nonce and any(previous == nonce for _, previous in hits):
            return JSONResponse({"detail": "Request denied"}, status_code=403)
        if len(hits) >= self.max_requests:
            retry = max(1, int(self.window_seconds - (now - hits[0][0])) + 1)
            return JSONResponse(
                {"detail": "Rate limit exceeded. Try again shortly."},
                status_code=429,
                headers={"Retry-After": str(retry)},
            )
        hits.append((now, nonce))
        return await call_next(request)
