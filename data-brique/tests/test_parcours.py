"""POST /parcours : réponses Q1 à Q7 du parcours Product -> 3 arômes au format de l'écran Q8.

Usage (depuis data-brique/) : python -m pytest tests/test_parcours.py
Les exemples reprennent le JSON du Product du 01/12 (exemple_reponses_demo et les 2 phrases de Q7),
recopiés ici : le JSON lui-même n'est pas versionné.
"""
import json
import re

import pytest
from fastapi.testclient import TestClient

import api.main as principal
from api.main import app

# exemple_reponses_demo du Product, tel quel (les champs des écrans suivants sont ignorés par l'API)
EXEMPLE_PRODUCT = {
    "product": "yaourt", "envie": None, "fruits": ["mangue", "coco"], "q1": "mure", "q2": "onctueux",
    "sugar": "peu",
    "desc": "Un yaourt onctueux et peu sucré au goût de mangue bien mûre et juteuse et de noix de coco.",
    "aroma": "alphonso", "stage": "lancement", "volume": "500a5t", "budget": "200a300",
}
GLACE = {
    "product": "glace", "fruits": ["mangue"], "q1": "exotique", "sugar": "sans",
    "desc": "Une glace sans sucre ajouté, qui a un goût exotique, avec des notes de mangue exotique "
            "et de fruit de la passion.",
}
FRUIT_RARE = {"product": "yaourt", "fruits": ["aronia"]}
PRODUIT_LIBRE = {"product": "une sauce", "fruits": ["coing"], "tastes": "yuzu"}
TOUS = [EXEMPLE_PRODUCT, GLACE, FRUIT_RARE, PRODUIT_LIBRE]


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # le bloc with declenche le lifespan
        yield c


def _parcours(client, corps):
    reponse = client.post("/parcours", json=corps)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def _format_q8(r):
    assert len(r["aromes"]) == 3
    assert [a["rang"] for a in r["aromes"]] == [1, 2, 3]
    assert [a["proximite"] for a in r["aromes"]] == ["Très proche", "Proche", "Alternative"]
    for a in r["aromes"]:
        assert {"id", "label", "description", "proximite", "profil_sur_5", "usage", "references",
                "nb_produits_marche"} <= set(a)
        assert all(re.fullmatch(r"DEMO-\d{3}", code) for code in a["references"])
        if a["references"]:
            assert set(a["profil_sur_5"]) == {"Fruité", "Sucré", "Acidulé"}
            assert all(1 <= v <= 5 for v in a["profil_sur_5"].values())
            assert a["usage"].startswith("Convient")
        else:
            assert a["profil_sur_5"] is None
    assert r["version_modele"] == "v2.3.0-parcours"
    assert "ODbL" in r["attribution"]


def test_exemple_product_mangue_principale_et_demo_025(client):
    r = _parcours(client, EXEMPLE_PRODUCT)
    _format_q8(r)
    assert r["compris"]["type_produit"] == "yaourt"
    assert r["compris"]["aromes"] == ["mangue", "coco"]
    assert all(a["aromes"][0] == "mangue" for a in r["aromes"])
    assert any("DEMO-025" in a["references"] for a in r["aromes"])
    # l'association choisie par le client passe en premier
    assert r["aromes"][0]["aromes"] == ["mangue", "coco"]
    # « bien mûre » est une nuance (Q4), pas l'arôme mûre ; « onctueux » est une texture (Q5)
    assert "mûre" not in r["compris"]["aromes"]
    assert r["compris"]["contraintes"] == ["peu sucré"]
    assert r["sans_resultat"] is False


def test_glace_mangue_passion_sans_sucre_ajoute(client):
    r = _parcours(client, GLACE)
    _format_q8(r)
    assert r["compris"]["type_produit"] == "glace"
    assert r["compris"]["aromes"] == ["mangue", "fruit de la passion"]  # Q4 exotique ajoute la passion
    assert r["compris"]["contraintes"] == ["sans sucre ajouté"]  # distinct de « peu sucré »
    assert r["aromes"][0]["aromes"] == ["mangue", "fruit de la passion"]
    assert any("DEMO-025" in a["references"] for a in r["aromes"])
    assert r["nb_produits_etudies"] <= 50


def test_yaourt_mangue_bio_signale_le_label_absent(client):
    r = _parcours(client, {"product": "yaourt", "fruits": ["mangue"], "q1": "mure",
                           "desc": "Je cherche un arôme bio."})
    _format_q8(r)
    assert r["compris"]["contraintes"] == ["bio"]
    mangue = next(a for a in r["aromes"] if a["id"] == "mangue")
    assert "Label absent (bio)" in mangue["description"]
    assert "Mangue Alphonso" in mangue["description"]
    assert mangue["references"] == []
    assert mangue["sans_reference"] == []
    assert r["sans_resultat"] is False


def test_sucre_peu_et_sans_restent_distincts(client):
    peu = _parcours(client, {**GLACE, "sugar": "peu", "desc": None})
    sans = _parcours(client, {**GLACE, "desc": None})
    assert peu["compris"]["contraintes"] == ["peu sucré"]
    assert sans["compris"]["contraintes"] == ["sans sucre ajouté"]


def test_fruit_rare_sans_erreur(client):
    r = _parcours(client, FRUIT_RARE)
    _format_q8(r)
    assert r["compris"]["aromes"][0] == "aronia"
    assert r["sans_resultat"] is True  # aronia : aucune référence DEMO, création sur mesure


def test_sans_resultat_strict_principal_sur_mesure(client):
    # une association en rang 3 (« aronia + vanille ») a une référence, mais pas l'arôme principal
    r = _parcours(client, {"product": "yaourt", "fruits": ["aronia"], "tastes": "bissap"})
    _format_q8(r)
    assert r["compris"]["aromes"] == ["aronia", "bissap"]
    assert r["sans_resultat"] is True
    coing = _parcours(client, {"product": "une sauce", "fruits": ["coing"]})
    assert coing["sans_resultat"] is True  # coing : aucune référence DEMO
    # glace mangue : le principal a DEMO-025, même si l'étude de marché est limitée
    assert _parcours(client, GLACE)["sans_resultat"] is False


def test_fruits_ajoutes_a_la_banque(client):
    # DEMO-031 et suivantes : ananas, goyave et mûre ont maintenant une référence
    for fruit, code in [("ananas", "DEMO-039"), ("goyave", "DEMO-047"), ("mure", "DEMO-053")]:
        r = _parcours(client, {"product": "yaourt", "fruits": [fruit]})
        assert r["sans_resultat"] is False
        assert code in r["aromes"][0]["references"] or any(code in a["references"] for a in r["aromes"])


def test_produit_en_texte_libre_sans_erreur(client):
    r = _parcours(client, PRODUIT_LIBRE)
    _format_q8(r)
    assert r["compris"]["type_produit"] is None
    assert r["compris"]["aromes"] == ["coing", "yuzu"]
    assert any("tout le catalogue" in m for m in r["remarques"])
    assert r["sans_resultat"] is True  # coing : création sur mesure


def _valeurs(objet):
    """Toutes les valeurs texte d'une réponse ; les clés (« Fruité » imposé par Q8 est aussi une
    marque du catalogue) ne sont pas du texte affiché au client."""
    if isinstance(objet, dict):
        return " ".join(_valeurs(v) for v in objet.values())
    if isinstance(objet, list):
        return " ".join(_valeurs(v) for v in objet)
    return str(objet)


def test_aucune_marque_aucun_prix(client):
    for corps in TOUS:
        r = _parcours(client, corps)
        texte = json.dumps(r, ensure_ascii=False)
        # seuls mots autorises : la demande du client, les noms d'aromes (« mangue coco » est aussi
        # un nom de produit) et « aucun » des phrases generees (c'est aussi une marque du catalogue)
        autorise = " | ".join([_valeurs(corps), *(" ".join(a["aromes"]) for a in r["aromes"]),
                               " ".join(r["compris"]["aromes"]), "aucun aucune"])
        assert principal.noms_du_commerce.trouves(_valeurs(r), autorise=autorise) == []
        assert not re.search(r"prix|dosage|€|\beur\b|euros?", texte, re.IGNORECASE)
        assert all(not ({"prix_euro_kg_fictif", "dosage_pct_fictif"} & set(a)) for a in r["aromes"])


def test_marque_dans_les_gouts_jamais_reprise(client):
    r = _parcours(client, {"product": "soda", "fruits": ["citron"], "tastes": "Coca-Cola"})
    texte = json.dumps(r, ensure_ascii=False).lower()
    assert "coca" not in texte


def test_sans_gout_refuse(client):
    assert client.post("/parcours", json={"product": "yaourt", "fruits": []}).status_code == 422
    assert client.post("/parcours", json={"product": "yaourt", "fruits": ["a", "b", "c", "d", "e"]}
                       ).status_code == 422
