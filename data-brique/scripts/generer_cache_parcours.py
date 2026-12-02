"""Cache de POST /parcours pour la démo en ligne (ticket #37) : le site n'a ni Python ni Ollama.

Usage (depuis data-brique/, Ollama lancé, catalogue complet indexé) :
  .venv/Scripts/python scripts/generer_cache_parcours.py              # N0, N1, N2 (reprend où il s'est arrêté)
  .venv/Scripts/python scripts/generer_cache_parcours.py --niveaux N0  # un seul niveau
  .venv/Scripts/python scripts/generer_cache_parcours.py --verifier    # contrôles sur tout le cache
  .venv/Scripts/python scripts/generer_cache_parcours.py --estimer     # durée et taille de N3 et N4

Entrée : docs/parcours_product_2026-12-01.json (parcours du Product, non versionné) : les 9 produits
de Q1, les fruits de Q3 (fruits_reconnus sans les génériques), les sucres de Q6, les exemples.
Sortie : data/cache_parcours/<produit>.json (un fichier par produit) et index.json.

Les réponses sont calculées en appelant Parcours directement (pas en HTTP) et validées par le
modèle Pydantic de l'API : elles ont exactement le format de POST /parcours.

Niveaux :
  N0 : exemple_reponses_demo et les 2 exemples de Q7 (réponses exactes, avec nuance, texture, desc) ;
       le parcours pilote n'est PAS ici : il est ajouté par scripts/preparer-cache-pilote.mjs (Tech) ;
  N1 : produit + 1 fruit ;
  N2 : produit + 1 fruit + sucre ;
  N3 : produit + 2 fruits ; N4 : produit + 2 fruits + sucre (non calculés, seulement estimés).
Clé : "produit|fruit1|fruit2|sucre", ids du parcours, "-" si absent (tous les niveaux). La nuance (q1)
et la texture (q2) restent dans "demande" : Nest les compare et signale une réponse « partielle ».
Format vérifié par scripts/importer-cache-parcours.mjs (clé à 4 parties, règle de repli en 5 étapes).
"""
import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RACINE))
PARCOURS_JSON = RACINE / "docs" / "parcours_product_2026-12-01.json"
SORTIE = RACINE / "data" / "cache_parcours"
SAUVEGARDE_TOUS_LES = 25  # réponses calculées entre deux écritures du fichier produit
VERSION_CONTRAT = "v2.4.0-parcours (issue #44 : champs enrichis ; clés à 4 parties inchangées)"
REGLE_REPLI = [
    {"etape": 1, "cle": "produit|fruit1|fruit2|sucre", "description": "clé exacte"},
    {"etape": 2, "cle": "produit|fruit1|fruit2|-", "description": "sans le sucre"},
    {"etape": 3, "cle": "produit|fruit1|-|sucre", "description": "sans le 2e fruit"},
    {"etape": 4, "cle": "produit|fruit1|-|-", "description": "produit et 1er fruit seuls"},
    {"etape": 5, "cle": None, "description": "écran « pas d'arôme assez proche » (Q8bis)"},
]
# Q7, 2e exemple : réponses structurées qui produisent cette phrase (envie « exotique », nuance
# « exotique » qui ajoute le fruit de la passion, sans sucre ajouté)
PHRASE_GLACE = ("Une glace sans sucre ajouté, qui a un goût exotique, avec des notes de mangue exotique "
                "et de fruit de la passion.")
DEMANDE_GLACE = {"product": "glace", "envie": "exotique", "fruits": ["mangue", "fruit-de-la-passion"],
                 "q1": "exotique", "sugar": "sans", "desc": PHRASE_GLACE}
CHAMPS_API = ("product", "fruits", "tastes", "q1", "q2", "sugar", "desc")


def cle(demande: dict) -> str:
    fruits = demande.get("fruits") or []
    return "|".join([demande["product"], fruits[0] if fruits else "-",
                     fruits[1] if len(fruits) > 1 else "-", demande.get("sugar") or "-"])


def lire_parcours(chemin: Path = PARCOURS_JSON) -> dict:
    if not chemin.exists():
        sys.exit(f"{chemin} introuvable : copier le JSON du Product (non versionné) à cet endroit.")
    parcours = json.loads(chemin.read_text(encoding="utf-8"))
    q = {question["id"]: question for question in parcours["questions"]}
    produits = [r["id"] for r in q["Q1"]["reponses"]]
    fruits = [f["id"] for famille in q["Q3"]["fruits_reconnus"]["par_famille"].values()
              for f in famille if not f["generique"]]
    sucres = [r["id"] for r in q["Q6"]["reponses"]]
    demo = {k: v for k, v in parcours["exemple_reponses_demo"].items() if k in CHAMPS_API}
    exemples = q["Q7"]["exemples"]
    # le 1er exemple de Q7 est exactement la phrase de exemple_reponses_demo : même clé, même réponse
    assert exemples[0] == demo["desc"] and exemples[1] == PHRASE_GLACE, "exemples Q7 modifiés"
    return {"version": parcours["meta"]["version"], "produits": produits, "fruits": fruits,
            "sucres": sucres, "n0": [demo, DEMANDE_GLACE]}


def demandes(niveau: str, valeurs: dict) -> list[dict]:
    p, f, s = valeurs["produits"], valeurs["fruits"], valeurs["sucres"]
    if niveau == "N0":
        return valeurs["n0"]
    if niveau == "N1":
        return [{"product": x, "fruits": [y]} for x in p for y in f]
    if niveau == "N2":
        return [{"product": x, "fruits": [y], "sugar": z} for x in p for y in f for z in s]
    if niveau == "N3":
        return [{"product": x, "fruits": [y, w]} for x in p for y in f for w in f if w != y]
    if niveau == "N4":
        return [{"product": x, "fruits": [y, w], "sugar": z} for x in p for y in f for w in f if w != y
                for z in s]
    raise ValueError(niveau)


class Cache:
    """Un fichier JSON par produit : {"produit", "reponses": {clé: {"niveau", "demande", "reponse"}}}."""

    def __init__(self, dossier: Path = SORTIE):
        self.dossier = dossier
        self.fichiers = {}
        for chemin in sorted(dossier.glob("*.json")):
            if chemin.name != "index.json":
                self.fichiers[chemin.stem] = json.loads(chemin.read_text(encoding="utf-8"))

    def reponses(self, produit: str) -> dict:
        return self.fichiers.setdefault(produit, {"produit": produit, "reponses": {}})["reponses"]

    def sauver(self, produit: str) -> None:
        self.dossier.mkdir(parents=True, exist_ok=True)
        chemin = self.dossier / f"{produit}.json"
        temporaire = chemin.with_suffix(".json.tmp")  # écriture atomique : reprise sans fichier tronqué
        temporaire.write_text(json.dumps(self.fichiers[produit], ensure_ascii=False, separators=(",", ":"),
                                         sort_keys=False) + "\n", encoding="utf-8")
        os.replace(temporaire, chemin)

    def toutes(self):
        for produit, contenu in self.fichiers.items():
            for k, entree in contenu["reponses"].items():
                yield produit, k, entree


class Calcul:
    """Parcours appelé directement, sortie validée par le modèle de l'API (format exact)."""

    def __init__(self):
        from api.main import DemandeParcours, ReponseParcours
        from src.moteur_v1 import CATALOGUE_DEFAUT
        from src.moteur_v2 import CATALOGUE_COMPLET
        from src.moteur_v22 import ATTRIBUTION, MoteurV22, NomsDuCommerce
        from src.parcours import VERSION_PARCOURS, Parcours
        moteur = MoteurV22()
        chemins = [CATALOGUE_DEFAUT] + ([CATALOGUE_COMPLET] if moteur.catalogue == "complet" else [])
        self.noms = NomsDuCommerce(chemins)
        self.parcours = Parcours(moteur, self.noms)
        self.Demande, self.Reponse = DemandeParcours, ReponseParcours
        self.version, self.attribution = VERSION_PARCOURS, ATTRIBUTION
        self.catalogue = moteur.catalogue

    def repondre(self, demande: dict) -> dict:
        d = self.Demande(**demande)
        projet = self.parcours.projet(d.product, d.fruits, d.tastes, d.q1, d.q2, d.sugar, d.desc)
        reponse = self.Reponse(**self.parcours.aromes(projet), version_modele=self.version,
                               attribution=self.attribution)
        return reponse.model_dump(mode="json", by_alias=True)


def copie_classique(reponse_n1: dict) -> dict:
    """Réponse N1 recopiée pour sugar « classique » : identique, sauf profil_demande.Sucré = 4."""
    from src.parcours import SUCRE_SUR_5
    copie = json.loads(json.dumps(reponse_n1))
    copie["profil_demande"]["Sucré"] = SUCRE_SUR_5["classique"]
    return copie


def generer(niveaux: list[str], valeurs: dict, cache: Cache, calcul: Calcul) -> list[float]:
    durees = []
    for niveau in niveaux:
        liste = demandes(niveau, valeurs)
        a_faire = [d for d in liste if cle(d) not in cache.reponses(d["product"])]
        print(f"[{niveau}] {len(liste)} clés, {len(liste) - len(a_faire)} déjà en cache, {len(a_faire)} à calculer",
              flush=True)
        modifies, debut_niveau = {}, time.time()
        for i, demande in enumerate(a_faire, 1):
            k, produit = cle(demande), demande["product"]
            n1 = f"{produit}|{demande['fruits'][0]}|-|-"
            if niveau == "N2" and demande.get("sugar") == "classique" and n1 in cache.reponses(produit):
                # « sucré comme d'habitude » n'ajoute aucune contrainte : même calcul que N1 ; seul
                # profil_demande.Sucré diffère (4 au lieu de null), comme l'API (option A, revue #45)
                entree = {"niveau": niveau, "demande": demande, "copie_de": n1,
                          "reponse": copie_classique(cache.reponses(produit)[n1]["reponse"])}
            else:
                debut = time.time()
                entree = {"niveau": niveau, "demande": demande, "reponse": calcul.repondre(demande)}
                durees.append(time.time() - debut)
            cache.reponses(produit)[k] = entree
            modifies[produit] = modifies.get(produit, 0) + 1
            if modifies[produit] >= SAUVEGARDE_TOUS_LES:
                cache.sauver(produit)
                modifies[produit] = 0
            if i % 50 == 0 or i == len(a_faire):
                ecoule = time.time() - debut_niveau
                reste = ecoule / i * (len(a_faire) - i)
                print(f"[{niveau}] {i}/{len(a_faire)} ({100 * i / len(a_faire):.0f} %) · "
                      f"{ecoule / i:.2f} s par clé · reste ~{reste / 60:.1f} min", flush=True)
        for produit in modifies:
            cache.sauver(produit)
    return durees


def taille_cache(dossier: Path = SORTIE) -> int:
    return sum(c.stat().st_size for c in dossier.glob("*.json") if c.name != "index.json")


def ecrire_index(valeurs: dict, cache: Cache, calcul_version: str, duree_moyenne: float | None) -> dict:
    par_niveau, par_produit = {}, {}
    for produit, _, entree in cache.toutes():
        par_niveau[entree["niveau"]] = par_niveau.get(entree["niveau"], 0) + 1
        par_produit[produit] = par_produit.get(produit, 0) + 1
    attendus = {n: len({cle(d) for d in demandes(n, valeurs)}) for n in ("N0", "N1", "N2")}
    couverts = [n for n, total in attendus.items() if par_niveau.get(n, 0) >= total]
    n_cles = sum(par_niveau.values())
    taille = taille_cache()
    octets_par_cle = taille / n_cles if n_cles else 0
    estimation = {}
    for n in ("N3", "N4"):
        total = len(demandes(n, valeurs))
        estimation[n] = {"cles": total,
                         "duree_estimee_h": round(total * duree_moyenne / 3600, 1) if duree_moyenne else None,
                         "taille_estimee_mo": round(total * octets_par_cle / 1e6, 1)}
    index = {
        "version_modele": calcul_version,
        "version_contrat": VERSION_CONTRAT,
        "date": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source_parcours": f"parcours Product version {valeurs['version']}",
        "format_cle": "produit|fruit1|fruit2|sucre (ids du parcours Q1, Q3, Q6 ; « - » si absent)",
        "format_entree": "{niveau, demande, reponse} ; reponse a exactement le format de POST /parcours ; "
                         "copie_de : clé N1 recopiée (sucre « classique » = aucune contrainte), identique "
                         "sauf profil_demande.Sucré = 4",
        "niveaux_couverts": couverts,
        "niveaux": {"N0": "exemple_reponses_demo et exemples Q7 (réponses exactes) ; pilote ajouté par "
                          "scripts/preparer-cache-pilote.mjs",
                    "N1": "produit + 1 fruit", "N2": "produit + 1 fruit + sucre",
                    "N3": "produit + 2 fruits (non calculé)", "N4": "produit + 2 fruits + sucre (non calculé)"},
        "nombre_cles": n_cles, "cles_par_niveau": par_niveau, "cles_par_produit": par_produit,
        "fichiers": [f"{p}.json" for p in sorted(cache.fichiers)],
        "taille_octets": taille,
        "valeurs": {"produits": valeurs["produits"], "fruits": valeurs["fruits"], "sucres": valeurs["sucres"]},
        "regle_repli": REGLE_REPLI,
        "duree_moyenne_s_par_reponse": round(duree_moyenne, 3) if duree_moyenne else None,
        "non_calcules": estimation,
        "avertissement": "Références DEMO et profil_sur_5 fictifs ; profil_demande indicatif ; étude de marché "
                         "sur Open Food Facts (ODbL), attribution à afficher. Aucune marque ; prix_euro_kg et "
                         "dosage_pct toujours null (statut « indisponible »).",
    }
    (SORTIE / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return index


def _valeurs_texte(objet) -> str:
    if isinstance(objet, dict):
        return " ".join(_valeurs_texte(v) for v in objet.values())
    if isinstance(objet, list):
        return " ".join(_valeurs_texte(v) for v in objet)
    return str(objet)


def marques_du_catalogue() -> set[str]:
    """Marques (colonne brands) des catalogues, au format de NomsDuCommerce, sans les mots courants."""
    import pandas as pd
    from src.moteur_v1 import CATALOGUE_DEFAUT
    from src.moteur_v2 import CATALOGUE_COMPLET
    from src.moteur_v22 import MOTS_COURANTS, _mots
    marques = set()
    for chemin in (CATALOGUE_DEFAUT, CATALOGUE_COMPLET):
        if Path(chemin).exists():
            df = pd.read_csv(chemin, dtype=str, usecols=["brands"])
            marques |= {_mots(m.strip()) for b in df["brands"].dropna() for m in b.split(",") if len(m.strip()) > 3}
    return {m for m in marques if m.strip() and m.strip() not in MOTS_COURANTS}


def verifier(cache: Cache) -> dict:
    """3 arômes aux nom_arome différents, aucun prix ni dosage, aucune marque du catalogue (colonne brands).

    Le texte de /parcours est entièrement généré par gabarits, sans LLM : il ne contient que des noms
    d'arômes, le type de produit et les textes de la banque DEMO. Ces sources sont autorisées (comme
    le brouillon factuel de /conversation) : « vanille », « cola », « fruité », « crème dessert » ou
    « aucun » sont aussi des marques enregistrées dans Open Food Facts. Les arômes distincts sont
    listés pour relecture : c'est par eux seuls qu'un nom du commerce pourrait entrer."""
    import pandas as pd
    from src.moteur_v22 import BANQUE_DEFAUT, _mots
    from src.parcours import APPLICATIONS, SUCRE_SUR_5, USAGES_COURTS, VERSION_PARCOURS
    banque = pd.read_csv(BANQUE_DEFAUT, dtype=str).fillna("")
    texte_banque = " | ".join(banque["nom"] + " | " + banque["profil_sensoriel"] + " | " + banque["forme"])
    # gabarits fixes du code (conseil_utilisation, conseil_detail)
    gabarits = " | ".join([*USAGES_COURTS.values(), *APPLICATIONS.values(), "sur mesure"])
    marques = marques_du_catalogue()
    erreurs, sans_resultat, n, aromes = [], 0, 0, set()
    # sur les valeurs texte (les clés prix_euro_kg, dosage_pct… existent) ; « dosage » n'est permis
    # que dans la phrase de renvoi vers un aromaticien
    prix = re.compile(r"prix|tarif|dosage|€|\beur\b|euros?|\d\s*%|\d\s*(?:g|mg|ppm)\b", re.IGNORECASE)
    for produit, k, entree in cache.toutes():
        r, n = entree["reponse"], n + 1
        if len(r["aromes"]) != 3 or [a["rang"] for a in r["aromes"]] != [1, 2, 3]:
            erreurs.append((k, "pas 3 arômes"))
        sucre_attendu = SUCRE_SUR_5.get(entree["demande"].get("sugar") or "")
        if r.get("profil_demande", {}).get("Sucré") != sucre_attendu:  # revue PR #45, point 1
            erreurs.append((k, f"profil_demande.Sucré {r.get('profil_demande', {}).get('Sucré')} au lieu de "
                               f"{sucre_attendu}"))
        noms = [a.get("nom_arome") for a in r["aromes"]]
        if len(set(noms)) != len(noms):  # revue PR #45 : deux cartes ne doivent pas porter le même nom
            erreurs.append((k, f"nom_arome en double {noms}"))
        if prix.search(_valeurs_texte(r).replace("dosage à définir avec un aromaticien Givaudan", "")):
            erreurs.append((k, "prix ou dosage"))
        if any(a.get("prix_euro_kg") is not None or a.get("dosage_pct") is not None
               or a.get("prix_dosage_statut") != "indisponible" for a in r["aromes"]):
            erreurs.append((k, "prix ou dosage non null"))
        if r.get("version_modele") != VERSION_PARCOURS or "reperes_marche" not in r:
            erreurs.append((k, f"version {r.get('version_modele')}"))
        noms_aromes = [x for a in r["aromes"] for x in a["aromes"]] + r["compris"]["aromes"]
        aromes.update(noms_aromes)
        m = r.get("reperes_marche", {})
        autorise = _mots(" | ".join([_valeurs_texte(entree["demande"]), *noms_aromes,
                                     str(r["compris"]["type_produit"]), texte_banque, "aucun aucune",
                                     gabarits, _valeurs_texte(m.get("aromes_observes", [])),
                                     _valeurs_texte(m.get("provenance", {}))]))
        aromes.update(o["arome"] for o in m.get("aromes_observes", []))
        texte = _mots(_valeurs_texte(r))
        trouvees = sorted(m.strip() for m in marques if m in texte and m not in autorise)
        if trouvees:
            erreurs.append((k, f"marque {trouvees}"))
        sans_resultat += bool(r["sans_resultat"])
    return {"cles": n, "erreurs": erreurs, "sans_resultat": sans_resultat,
            "pct_sans_resultat": round(100 * sans_resultat / n, 1) if n else 0.0,
            "taille_octets": taille_cache(), "aromes": sorted(aromes)}


def main() -> None:
    arguments = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    arguments.add_argument("--niveaux", nargs="+", default=["N0", "N1", "N2"], choices=["N0", "N1", "N2"])
    arguments.add_argument("--verifier", action="store_true")
    arguments.add_argument("--estimer", action="store_true")
    a = arguments.parse_args()
    valeurs, cache = lire_parcours(), Cache()
    if a.estimer:
        index = json.loads((SORTIE / "index.json").read_text(encoding="utf-8"))
        print(json.dumps(index["non_calcules"], ensure_ascii=False, indent=2))
        return
    if a.verifier:
        bilan = verifier(cache)
        print(f"{bilan['cles']} clés · {bilan['taille_octets'] / 1e6:.2f} Mo · sans_resultat "
              f"{bilan['sans_resultat']} ({bilan['pct_sans_resultat']} %) · erreurs {len(bilan['erreurs'])}")
        for k, raison in bilan["erreurs"][:20]:
            print("  ", k, raison)
        print(f"{len(bilan['aromes'])} arômes distincts (à relire) : {', '.join(bilan['aromes'])}")
        sys.exit(1 if bilan["erreurs"] else 0)
    calcul = Calcul()
    print(f"catalogue {calcul.catalogue} · {len(valeurs['produits'])} produits · {len(valeurs['fruits'])} fruits"
          f" · sucres {valeurs['sucres']}", flush=True)
    durees = generer(a.niveaux, valeurs, cache, calcul)
    precedent = SORTIE / "index.json"
    moyenne = sum(durees) / len(durees) if durees else (
        json.loads(precedent.read_text(encoding="utf-8")).get("duree_moyenne_s_par_reponse")
        if precedent.exists() else None)
    index = ecrire_index(valeurs, cache, calcul.version, moyenne)
    print(f"index : {index['nombre_cles']} clés, niveaux couverts {index['niveaux_couverts']}, "
          f"{index['taille_octets'] / 1e6:.2f} Mo, {moyenne or 0:.2f} s par réponse calculée")


if __name__ == "__main__":
    main()
