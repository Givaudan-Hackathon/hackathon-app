"""Vérifie les protections indépendamment du catalogue et d'Ollama."""
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from api.security import HttpSecurityMiddleware, ServiceSecurity, require_service


def test_startup_requires_secret(monkeypatch):
    monkeypatch.delenv("DATA_API_SECRET")
    with pytest.raises(RuntimeError, match="DATA_API_SECRET"):
        ServiceSecurity()


def test_authentication_size_rate_and_headers(monkeypatch):
    monkeypatch.setenv("DATA_API_BODY_LIMIT_BYTES", "1024")
    monkeypatch.setenv("DATA_API_RATE_LIMIT_MAX_REQUESTS", "2")
    app = FastAPI()
    app.state.security = ServiceSecurity()
    app.add_middleware(HttpSecurityMiddleware)

    @app.post("/parcours", dependencies=[Depends(require_service)])
    def parcours(payload: dict):
        return payload

    @app.get("/sante")
    def sante():
        return {"statut": "ok"}

    with TestClient(app) as client:
        assert client.get("/sante").status_code == 200
        assert client.post("/parcours", json={}).status_code == 401
        assert client.post("/parcours", json={}, headers={"Authorization": "Bearer invalid"}).status_code == 401
        headers = {"Authorization": "Bearer " + "a" * 64}
        assert client.post("/parcours", json={"text": "x" * 2000}, headers=headers).status_code == 413
        response = client.post("/parcours", json={"fruit": "mangue"}, headers=headers)
        assert response.status_code == 200
        assert response.headers["x-content-type-options"] == "nosniff"
        assert client.post("/parcours", json={}, headers=headers).status_code == 200
        assert client.post("/parcours", json={}, headers=headers).status_code == 429
        assert client.get("/sante").status_code == 200
        contract = client.get("/openapi.json").json()
        assert contract["paths"]["/parcours"]["post"]["security"] == [{"DataService": []}]
