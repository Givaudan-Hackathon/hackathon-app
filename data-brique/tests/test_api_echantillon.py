"""Parcours API en mode de demarrage par defaut : catalogue echantillon, sans les vecteurs du
catalogue complet (revue de la PR #36). Le mode est force par la fixture, donc le resultat ne depend
pas de ce qui est installe sur le poste.

Usage (depuis data-brique/) : python -m pytest tests/test_api_echantillon.py
"""
import pytest
from fastapi.testclient import TestClient

import api.main as principal
from api.main import app
from src.moteur_v22 import MoteurV22


@pytest.fixture(scope="module")
def client_echantillon():
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(principal, "MoteurV22", lambda: MoteurV22(catalogue="echantillon"))
        with TestClient(app, headers={"Authorization": "Bearer " + "a" * 64}) as c:  # le bloc with declenche le lifespan
            yield c


def _tour(client, message, session_id=None):
    reponse = client.post("/conversation",
                          json={"session_id": session_id, "message": message, "guidage": True})
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def test_mode_echantillon_actif(client_echantillon):
    assert principal.moteur_v22.catalogue == "echantillon"


def test_limette_devient_citron_vert(client_echantillon):
    corps = _tour(client_echantillon, "un soda à la limette")
    assert corps["compris"]["arome"] == "citron vert"
    corps = _tour(client_echantillon, "Je ne sais pas, proposez-moi", corps["session_id"])
    assert corps["etape"] == "pistes" and corps["pistes"]
    assert all("limette" not in p["id"] and "limette" not in p["nom"].lower() for p in corps["pistes"])


def test_variante_deja_precisee_va_aux_pistes(client_echantillon):
    corps = _tour(client_echantillon, "un yaourt à la fraise des bois")
    assert corps["etape"] == "pistes" and corps["pistes"] and corps["questions"] == []


def test_reponse_mixte_pendant_affiner_garde_la_contrainte(client_echantillon):
    corps = _tour(client_echantillon, "un yaourt à la fraise")
    assert corps["etape"] == "affiner"
    corps = _tour(client_echantillon, "Fraise mûre, mais sans sucre", corps["session_id"])
    assert "fraise mûre" in corps["compris"]["profil"]
    assert "sans sucre" in corps["compris"]["contraintes"]


def test_reponse_mixte_pendant_affiner_garde_le_changement_de_type(client_echantillon):
    corps = _tour(client_echantillon, "un yaourt à la fraise")
    corps = _tour(client_echantillon, "Finalement une boisson à la fraise mûre", corps["session_id"])
    assert "boisson" in (corps["compris"]["type_produit"] or "")
    assert "yaourt" not in (corps["compris"]["type_produit"] or "")


def test_choix_refuse_et_bio_conserve(client_echantillon):
    corps = _tour(client_echantillon, "un yaourt à la fraise")
    corps = _tour(client_echantillon, "Pas juteuse, plutôt acidulée", corps["session_id"])
    assert "juteuse" not in corps["compris"]["profil"]
    corps = _tour(client_echantillon, "un yaourt à la fraise")
    corps = _tour(client_echantillon, "Je ne sais pas pour le goût, mais il doit être bio", corps["session_id"])
    assert "bio" in corps["compris"]["contraintes"] and corps["etape"] == "pistes"
