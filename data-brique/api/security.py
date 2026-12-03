"""Protection HTTP de la frontière privée NestJS -> Data."""
import os
import re
import threading
import time
from hmac import compare_digest

from fastapi import HTTPException, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.security.utils import get_authorization_scheme_param
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

bearer = HTTPBearer(auto_error=False, scheme_name="DataService")
SERVICE_ERRORS = {
    401: {"description": "Authentification de service absente ou invalide."},
    413: {"description": "Corps de requête trop volumineux."},
    429: {"description": "Limite de requêtes atteinte."},
}


def _integer(name, default, minimum, maximum):
    value = os.environ.get(name, str(default))
    if not re.fullmatch(r"[0-9]+", value) or not minimum <= int(value) <= maximum:
        raise RuntimeError(f"{name} doit être un entier de {minimum} à {maximum}.")
    return int(value)


class ServiceSecurity:
    def __init__(self):
        secret = os.environ.get("DATA_API_SECRET", "")
        if not re.fullmatch(r"[a-f0-9]{64}", secret):
            raise RuntimeError("DATA_API_SECRET manquante ou invalide (64 caractères hexadécimaux).")
        self.secret = secret
        self.body_limit = _integer("DATA_API_BODY_LIMIT_BYTES", 32768, 1024, 131072)
        self.window = _integer("DATA_API_RATE_LIMIT_WINDOW_MS", 60000, 1000, 600000) / 1000
        self.maximum = _integer("DATA_API_RATE_LIMIT_MAX_REQUESTS", 120, 1, 10000)
        self.lock = threading.Lock()
        self.started = time.monotonic()
        self.count = 0

    def matches(self, scheme, token):
        return scheme.lower() == "bearer" and compare_digest(token.encode("utf-8"), self.secret.encode("ascii"))

    def check(self, credentials):
        if credentials is None or not self.matches(credentials.scheme, credentials.credentials):
            raise HTTPException(401, "Accès réservé aux services autorisés.",
                                headers={"WWW-Authenticate": "Bearer"})
        with self.lock:
            now = time.monotonic()
            if now - self.started >= self.window:
                self.started, self.count = now, 0
            if self.count >= self.maximum:
                raise HTTPException(
                    429, "Trop de demandes. Réessayez dans un instant.",
                    headers={"Retry-After": str(max(1, int(self.window - (now - self.started) + 0.999)))},
                )
            self.count += 1


def require_service(request: Request, credentials: HTTPAuthorizationCredentials | None = Security(bearer)):
    request.app.state.security.check(credentials)


class HttpSecurityMiddleware:
    """Limite les corps POST avant désérialisation et ajoute des en-têtes défensifs."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def secured_send(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                headers["Referrer-Policy"] = "no-referrer"
            await send(message)

        if scope["method"] == "POST":
            security = scope["app"].state.security
            scheme, token = get_authorization_scheme_param(Headers(scope=scope).get("authorization"))
            if not security.matches(scheme, token):
                response = JSONResponse(
                    {"detail": "Accès réservé aux services autorisés."},
                    status_code=401, headers={"WWW-Authenticate": "Bearer"},
                )
                await response(scope, receive, secured_send)
                return
            limit = security.body_limit
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunk = message.get("body", b"")
                if len(body) + len(chunk) > limit:
                    response = JSONResponse({"detail": "Requête trop volumineuse."}, status_code=413)
                    await response(scope, receive, secured_send)
                    return
                body.extend(chunk)
                if not message.get("more_body", False):
                    break

            async def limited_receive():
                nonlocal body
                if body is not None:
                    message = {"type": "http.request", "body": bytes(body), "more_body": False}
                    body = None
                    return message
                return await receive()

            await self.app(scope, limited_receive, secured_send)
        else:
            await self.app(scope, receive, secured_send)
