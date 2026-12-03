"""POST /parcours : réponses Q1 à Q7 du parcours Product -> 3 arômes au format de l'écran Q8.

Usage (depuis data-brique/) : python -m pytest tests/test_parcours.py
Les exemples reprennent le JSON du Product du 01/12 (exemple_reponses_demo et les 2 phrases de Q7),
recopiés ici : le JSON lui-même n'est pas versionné.
"""
import json
import re
from pathlib import Path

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
# parcours pilote de l'issue #44 (sans sugar)
PILOTE = {"product": "yaourt", "fruits": ["mangue", "fruit-de-la-passion"], "q1": "mure", "q2": "onctueux"}
FRUIT_RARE = {"product": "yaourt", "fruits": ["aronia"]}
PRODUIT_LIBRE = {"product": "une sauce", "fruits": ["coing"], "tastes": "yuzu"}
TOUS = [EXEMPLE_PRODUCT, GLACE, FRUIT_RARE, PRODUIT_LIBRE]


@pytest.fixture(scope="module")
def client():
    with TestClient(app, headers={"Authorization": "Bearer " + "a" * 64}) as c:  # le bloc with declenche le lifespan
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
        # ajouts V2.4 (issue #44)
        assert a["nom_arome"] and a["conseil_utilisation"].endswith("aromaticien Givaudan.")
        assert a["profil_sur_5_statut"] == ("fictif" if a["profil_sur_5"] else "indisponible")
        assert a["prix_euro_kg"] is None and a["dosage_pct"] is None
        assert a["prix_dosage_statut"] == "indisponible"
        assert (a["conseil_detail"] is None) == (not a["references"])
    assert len({a["nom_arome"] for a in r["aromes"]}) == 3  # 3 cartes, 3 noms différents
    assert r["profil_demande"]["Fruité"] == 4 and r["profil_demande_statut"] == "indicatif"
    m = r["reperes_marche"]
    assert m["type_produit"] == r["compris"]["type_produit"]
    assert m["nb_produits_etudies"] == r["nb_produits_etudies"] <= m["nb_produits_du_type"]
    assert len(m["aromes_observes"]) <= 5 and m["categorie"]
    assert m["arome_principal"]["arome"] == r["compris"]["aromes"][0]
    assert 0 <= m["arome_principal"]["nb_produits_du_type"] <= m["nb_produits_du_type"]
    assert m["provenance"]["source"] == "Open Food Facts" and "ODbL" in m["provenance"]["licence"]
    assert r["version_modele"] == "v2.4.0-parcours"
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
    for corps in TOUS + [PILOTE]:
        r = _parcours(client, corps)
        # seuls mots autorises : la demande du client, les noms d'aromes (« mangue coco » est aussi
        # un nom de produit), « aucun » des phrases generees (c'est aussi une marque du catalogue),
        # et nos propres sources : arômes observés par le moteur, noms DEMO fictifs, provenance OFF
        m = r["reperes_marche"]
        autorise = " | ".join([_valeurs(corps), *(" ".join(a["aromes"]) for a in r["aromes"]),
                               " ".join(r["compris"]["aromes"]), "aucun aucune",
                               _valeurs(m["aromes_observes"]), _valeurs(m["provenance"]),
                               *(a["nom_arome"] for a in r["aromes"])])
        assert principal.noms_du_commerce.trouves(_valeurs(r), autorise=autorise) == []
        # prix et dosage : acceptés seulement à null, avec le statut « indisponible »
        for a in r["aromes"]:
            assert a["prix_euro_kg"] is None and a["dosage_pct"] is None
            assert a["prix_dosage_statut"] == "indisponible"
            assert not ({"prix_euro_kg_fictif", "dosage_pct_fictif"} & set(a))
        # aucune valeur texte ne donne un prix, un montant ou un dosage chiffré ; « dosage » n'apparaît
        # que dans la phrase de renvoi vers un aromaticien
        texte = _valeurs(r).replace("dosage à définir avec un aromaticien Givaudan", "")
        assert not re.search(r"prix|tarif|dosage|€|\beur\b|euros?|\d\s*%|\d\s*(?:g|mg|ppm)\b", texte,
                             re.IGNORECASE)


def test_marque_dans_les_gouts_jamais_reprise(client):
    r = _parcours(client, {"product": "soda", "fruits": ["citron"], "tastes": "Coca-Cola"})
    texte = json.dumps(r, ensure_ascii=False).lower()
    assert "coca" not in texte


def test_sans_gout_refuse(client):
    assert client.post("/parcours", json={"product": "yaourt", "fruits": []}).status_code == 422
    assert client.post("/parcours", json={"product": "yaourt", "fruits": ["a", "b", "c", "d", "e"]}
                       ).status_code == 422


# --- issue #44 : résultats attendus écrits AVANT d'exécuter le code (valeurs du prototype du contrat) ---

def test_pilote_enrichi(client):
    # les chiffres exacts (1 047 yaourts, 30 à la mangue, arômes observés, pistes) dépendent du
    # catalogue : ils ne valent qu'avec le catalogue complet (vecteurs bge-m3_complet.npz)
    if principal.moteur_v22.catalogue != "complet":
        pytest.skip(f"catalogue « {principal.moteur_v22.catalogue} » chargé : les chiffres exacts du "
                    "pilote ne valent qu'avec le catalogue complet (scripts/indexer_catalogue_complet.py, "
                    "voir docs/reproduire.md)")
    r = _parcours(client, PILOTE)
    _format_q8(r)
    a1, a2, a3 = r["aromes"]
    assert [a["id"] for a in r["aromes"]] == ["mangue+fruit-de-la-passion", "mangue", "mangue+amande"]
    assert a1["references"] == ["DEMO-025", "DEMO-035"]
    assert a1["nom_arome"] == "Mangue Alphonso + Fruit de la passion"
    assert a2["nom_arome"] == "Mangue Alphonso"
    assert a3["nom_arome"] == "Mangue Alphonso + Amande (sur mesure)"
    conseil = "Convient aux yaourts et desserts lactés ; dosage à définir avec un aromaticien Givaudan."
    assert a1["conseil_utilisation"] == a2["conseil_utilisation"] == conseil
    assert a3["conseil_utilisation"] == ("Convient aux yaourts et desserts lactés ; amande sur mesure, "
                                         "dosage à définir avec un aromaticien Givaudan.")
    assert a2["conseil_detail"].startswith("Mangue Alphonso (DEMO-025) : forme « soluble eau »")
    assert a1["profil_sur_5"] == {"Fruité": 4, "Sucré": 3, "Acidulé": 4}
    assert r["profil_demande"] == {"Fruité": 4, "Sucré": None, "Acidulé": 2}
    m = r["reperes_marche"]
    assert m["categorie"] == ["desserts_aromatises"]
    assert (m["nb_produits_du_type"], m["nb_produits_etudies"]) == (1047, 50)
    assert m["aromes_observes"] == [{"arome": "vanille", "nb_produits": 18},
                                    {"arome": "citron", "nb_produits": 11},
                                    {"arome": "fraise", "nb_produits": 9},
                                    {"arome": "mangue", "nb_produits": 7},
                                    {"arome": "framboise", "nb_produits": 6}]
    assert m["arome_principal"] == {"arome": "mangue", "nb_produits_du_type": 30}
    assert m["provenance"] == {"source": "Open Food Facts", "licence": "ODbL 1.0 (base) / DbCL (contenu)",
                               "export": "https://huggingface.co/datasets/openfoodfacts/product-database",
                               "revision": "99d3492", "date": "2026-11-10", "nb_produits_catalogue": 8943,
                               "catalogue_utilise": "complet", "nb_produits_catalogue_utilise": 8943}
    assert r["sans_resultat"] is False


def test_provenance_dit_le_catalogue_reellement_utilise(client):
    """Valable dans les deux modes : complet (8 943 produits) ou échantillon (repli sans vecteurs)."""
    p = _parcours(client, FRUIT_RARE)["reperes_marche"]["provenance"]
    moteur = principal.moteur_v22
    assert p["catalogue_utilise"] == moteur.catalogue in ("complet", "echantillon")
    assert p["nb_produits_catalogue_utilise"] == len(moteur.flavors)
    assert p["nb_produits_catalogue"] == 8943  # catalogue publié, inchangé
    if moteur.catalogue == "echantillon":
        assert p["nb_produits_catalogue_utilise"] < p["nb_produits_catalogue"]


@pytest.mark.parametrize("sugar, q1, attendu", [
    ("classique", "acidulee", {"Fruité": 4, "Sucré": None, "Acidulé": 4}),  # option C : non précisé
    ("peu", "exotique", {"Fruité": 4, "Sucré": 2, "Acidulé": 4}),
    ("sans", "nsp", {"Fruité": 4, "Sucré": 1, "Acidulé": None}),
    (None, None, {"Fruité": 4, "Sucré": None, "Acidulé": None}),
])
def test_profil_demande(client, sugar, q1, attendu):
    corps = {"product": "yaourt", "fruits": ["fraise"], **({"sugar": sugar} if sugar else {}),
             **({"q1": q1} if q1 else {})}
    assert _parcours(client, corps)["profil_demande"] == attendu


def test_sans_reference_nom_sur_mesure_et_profil_indisponible(client):
    r = _parcours(client, FRUIT_RARE)
    sans = [a for a in r["aromes"] if not a["references"]]
    assert sans, "aronia n'a aucune référence DEMO"
    for a in sans:
        assert "Aronia (sur mesure)" in a["nom_arome"]
        assert a["profil_sur_5"] is None and a["profil_sur_5_statut"] == "indisponible"
        assert a["conseil_detail"] is None
        assert a["conseil_utilisation"].startswith("Création sur mesure")


def test_produit_libre_reperes_sur_tout_le_catalogue(client):
    m = _parcours(client, PRODUIT_LIBRE)["reperes_marche"]
    assert m["type_produit"] is None
    assert len(m["categorie"]) > 1
    assert m["nb_produits_du_type"] == len(principal.moteur_v22.flavors)


def test_reference_sans_le_label_pas_creation_sur_mesure(client):
    """Mangue bio : Mangue Alphonso existe, mais pas en bio. Ce n'est pas une création sur mesure :
    le conseil dit quel label manque (résultat attendu écrit avant d'exécuter le code)."""
    r = _parcours(client, {"product": "yaourt", "fruits": ["mangue"], "q1": "mure",
                           "desc": "Je cherche un arôme bio."})
    mangue = next(a for a in r["aromes"] if a["id"] == "mangue")
    assert mangue["references"] == [] and mangue["sans_reference"] == []
    assert mangue["nom_arome"] == "Mangue Alphonso (sans bio)"
    assert mangue["conseil_utilisation"] == (
        "Convient aux yaourts et desserts lactés ; référence sans le label bio pour Mangue Alphonso, "
        "dosage à définir avec un aromaticien Givaudan.")
    assert "sur mesure" not in mangue["conseil_utilisation"]
    assert mangue["profil_sur_5"] is None and mangue["profil_sur_5_statut"] == "indisponible"


def test_trois_cartes_aux_noms_differents(client):
    """Revue PR #45 : « yuzu » et « yuzu + agrumes » retombaient sur la même référence DEMO-010 et
    donnaient deux cartes « Yuzu ». La 2e laisse la place à la piste suivante du marché (résultat
    attendu écrit avant d'exécuter le code)."""
    r = _parcours(client, {"product": "eau", "fruits": ["yuzu"]})
    _format_q8(r)  # vérifie aussi 3 nom_arome différents
    noms = [a["nom_arome"] for a in r["aromes"]]
    assert noms.count("Yuzu") == 1
    assert "yuzu+agrumes" not in [a["id"] for a in r["aromes"]]
    assert all(a["aromes"][0] == "yuzu" for a in r["aromes"])
    assert [a["rang"] for a in r["aromes"]] == [1, 2, 3]


CACHE_PARCOURS = Path(__file__).resolve().parents[1] / "data" / "cache_parcours"
CLES_COHERENCE = ["yaourt|mangue|coco|peu", "glace|mangue|fruit-de-la-passion|sans", "yaourt|fraise|-|-",
                  "yaourt|fraise|-|classique", "yaourt|fraise|-|peu", "yaourt|fraise|-|sans", "eau|yuzu|-|-",
                  "eau|yuzu|-|classique", "soda|citron-vert|-|peu", "sirop|aronia|-|-"]


@pytest.mark.parametrize("cle", CLES_COHERENCE)
def test_cache_egal_api(client, cle):
    """Revue PR #45, point 1 : la production (cache) et l'API locale donnent la même réponse, y compris
    pour les copies « classique », identiques à N1 (option C : profil_demande.Sucré null)."""
    if principal.moteur_v22.catalogue != "complet":
        pytest.skip("le cache est calculé avec le catalogue complet : comparaison impossible en mode échantillon")
    entree = json.loads((CACHE_PARCOURS / f"{cle.split('|')[0]}.json").read_text(encoding="utf-8"))["reponses"][cle]
    assert _parcours(client, entree["demande"]) == entree["reponse"]
    if entree["demande"].get("sugar") == "classique":
        n1 = json.loads((CACHE_PARCOURS / f"{cle.split('|')[0]}.json").read_text(encoding="utf-8"))[
            "reponses"][entree["copie_de"]]["reponse"]
        assert entree["reponse"] == n1 and entree["reponse"]["profil_demande"]["Sucré"] is None
