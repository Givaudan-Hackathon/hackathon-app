"""Cree la banque de references de demo (references fictives) et sa fiche .meta.json.

Usage (depuis data-brique/) : .venv/Scripts/python scripts/creer_banque_references.py
Sorties : data/processed/banque_references_demo.csv et banque_references_demo.meta.json.

Les references sont FICTIVES (codes DEMO-xxx) : elles imitent la structure d'un catalogue
d'aromes (gammes, familles, formes, labels, applications) decrite publiquement, sans reprendre
de vraies references Givaudan.
"""
import csv
import json
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
SORTIE = RACINE / "data" / "processed" / "banque_references_demo.csv"
COLONNES = ["code", "nom", "gamme", "famille", "profil_sensoriel", "forme", "labels",
            "applications", "inspire_de", "profil_fruite", "profil_sucre", "profil_acidule"]
DATE_CREATION = "2026-11-12T09:21:25+00:00"  # premiere generation ; les mises a jour gardent cette date
ESSENTIALS = "Givaudan, présentation publique de la gamme TasteEssentials® (famille {})"
COLLECTIONS = "Givaudan, présentation publique de la gamme TasteCollections (fruits et épices)"
SOLUTIONS = "Givaudan, présentation publique de la gamme TasteSolutions® ({})"

# nom, gamme, famille, profil sensoriel, forme, labels, applications
REFERENCES = [
    ("Citron jaune zesté", "TasteEssentials", "agrumes",
     "citron frais, zeste, légèrement acidulé", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|sucré|laitier"),
    ("Citron jaune bio", "TasteEssentials", "agrumes",
     "citron jaune juteux, notes de zeste, acidulé", "soluble eau", "naturel|bio|vegan",
     "boissons|sucré"),
    ("Citron vert frais", "TasteEssentials", "agrumes",
     "citron vert vif, zeste, acidulé, notes vertes", "soluble eau",
     "naturel|vegan|halal|casher|sans allergène", "boissons|sucré"),
    ("Citron vert bio", "TasteEssentials", "agrumes",
     "citron vert juteux, frais, légèrement amer", "soluble eau", "naturel|bio|vegan",
     "boissons|sucré"),
    ("Citron vert et menthe", "TasteEssentials", "agrumes",
     "citron vert acidulé, menthe fraîche, effet rafraîchissant", "soluble eau",
     "naturel|vegan|halal", "boissons"),
    ("Orange douce", "TasteEssentials", "agrumes",
     "orange mûre, juteuse, sucrée", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|sucré|laitier"),
    ("Orange bio", "TasteEssentials", "agrumes",
     "orange pressée, zeste, douce", "soluble eau", "naturel|bio|vegan", "boissons|sucré"),
    ("Pamplemousse", "TasteEssentials", "agrumes",
     "pamplemousse frais, amertume légère, zeste", "soluble eau", "naturel|vegan|halal",
     "boissons"),
    ("Pamplemousse rose", "TasteEssentials", "agrumes",
     "pamplemousse rose, fruité, peu amer", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|sucré"),
    ("Yuzu", "TasteEssentials", "agrumes",
     "yuzu floral, acidulé, notes de mandarine", "soluble eau", "naturel|vegan",
     "boissons|sucré"),
    ("Bergamote", "TasteEssentials", "agrumes",
     "bergamote fleurie, zeste, légèrement poivrée", "huile", "naturel|vegan",
     "boissons|sucré"),
    ("Agrumes mélangés", "TasteEssentials", "agrumes",
     "citron, orange et pamplemousse, frais et équilibré", "soluble eau",
     "naturel|vegan|halal|casher", "boissons|sucré|laitier"),
    ("Agrumes mélangés bio", "TasteEssentials", "agrumes",
     "citron et orange, frais, zesté", "soluble eau", "naturel|bio|vegan", "boissons"),
    ("Vanille bourbon", "TasteEssentials", "vanille",
     "vanille ronde, crémeuse, notes boisées", "soluble eau", "naturel|halal|casher",
     "sucré|laitier|boissons"),
    ("Vanille bio", "TasteEssentials", "vanille",
     "vanille douce, gourmande", "poudre", "naturel|bio|vegan", "sucré|laitier"),
    ("Café torréfié", "TasteEssentials", "café",
     "café torréfié, notes grillées, légère amertume", "soluble eau", "naturel|vegan|halal",
     "boissons|laitier|sucré"),
    ("Thé vert", "TasteEssentials", "thé",
     "thé vert frais, herbacé, légèrement astringent", "soluble eau", "naturel|vegan",
     "boissons"),
    ("Thé noir pêche", "TasteEssentials", "thé",
     "thé noir infusé, pêche juteuse", "soluble eau", "naturel|vegan|halal", "boissons"),
    ("Crème fraîche", "TasteEssentials", "laitier",
     "crème lactée, ronde, onctueuse", "poudre", "naturel|halal|casher", "laitier|sucré|salé"),
    ("Chocolat noir", "TasteEssentials", "chocolat",
     "cacao intense, notes torréfiées", "poudre", "naturel|vegan|halal",
     "sucré|laitier|boissons"),
    ("Menthe poivrée", "TasteEssentials", "menthe",
     "menthe poivrée, fraîche, puissante", "huile", "naturel|vegan|halal|casher",
     "boissons|sucré"),
    ("Menthe verte", "TasteEssentials", "menthe",
     "menthe douce, verte, rafraîchissante", "soluble eau", "naturel|vegan|bio",
     "boissons|sucré"),
    ("Fruits rouges", "TasteCollections", "fruits rouges",
     "fraise, framboise et cassis, fruité, légèrement acidulé", "soluble eau",
     "naturel|vegan|halal", "boissons|sucré|laitier"),
    ("Fraise mûre", "TasteCollections", "fruits rouges",
     "fraise mûre, sucrée, juteuse", "soluble eau", "naturel|vegan|sans allergène",
     "laitier|sucré|boissons"),
    ("Mangue Alphonso", "TasteCollections", "mangue",
     "mangue mûre, exotique, juteuse", "soluble eau", "naturel|vegan|halal",
     "boissons|laitier|sucré"),
    ("Noix de coco", "TasteCollections", "coco",
     "coco lactée, douce, exotique", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|laitier|sucré"),
    ("Gingembre", "TasteCollections", "gingembre",
     "gingembre piquant, frais, épicé", "huile", "naturel|vegan|halal|casher",
     "boissons|sucré|salé"),
    ("Sweetness", "TasteSolutions", "solution",
     "renforce la perception sucrée pour réduire le sucre ajouté", "soluble eau",
     "naturel|vegan|halal|casher", "boissons|sucré|laitier"),
    ("Mouthfeel", "TasteSolutions", "solution",
     "apporte de l'onctuosité et du corps avec moins de matières grasses", "poudre",
     "naturel|vegan|halal", "laitier|sucré|boissons"),
    ("Saltiness", "TasteSolutions", "solution",
     "renforce la perception salée pour réduire le sel", "poudre", "naturel|vegan|halal|casher",
     "salé"),
    # DEMO-031 et suivantes (01/12, parcours Product) : un fruit de Q3 sans référence chacun, par
    # nombre de produits du catalogue. La famille porte le nom de l'arôme (c'est elle qui rattache
    # la référence) ; le profil ne cite aucun autre fruit, pour ne compter que pour le sien.
    ("Grenadine", "TasteCollections", "grenadine",
     "grenadine rouge, sucrée, gourmande", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|sucré|laitier"),
    ("Abricot", "TasteCollections", "abricot",
     "abricot doré, juteux, légèrement acidulé", "soluble eau", "naturel|vegan|halal",
     "laitier|sucré|boissons"),
    ("Pomme verte", "TasteCollections", "pomme",
     "pomme croquante, acidulée, fraîche", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|sucré|laitier"),
    ("Cerise griotte", "TasteCollections", "cerise",
     "cerise noire, intense, légèrement acidulée", "soluble eau", "naturel|vegan|halal",
     "laitier|sucré|boissons"),
    ("Fruit de la passion", "TasteCollections", "fruit de la passion",
     "passion tropicale, acidulée, parfumée", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|laitier|sucré"),
    ("Myrtille sauvage", "TasteCollections", "myrtille",
     "myrtille douce, notes de baies des bois", "soluble eau", "naturel|vegan|bio",
     "laitier|sucré|boissons"),
    ("Banane", "TasteCollections", "banane",
     "banane ronde, crémeuse, sucrée", "poudre", "naturel|vegan|halal|casher",
     "laitier|sucré|boissons"),
    ("Raisin muscat", "TasteCollections", "raisin",
     "raisin blanc, sucré, juteux", "soluble eau", "naturel|vegan|halal",
     "boissons|sucré|laitier"),
    ("Ananas", "TasteCollections", "ananas",
     "ananas juteux, vif, tropical", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|laitier|sucré"),
    ("Kiwi", "TasteCollections", "kiwi",
     "kiwi vert, acidulé, frais", "soluble eau", "naturel|vegan",
     "boissons|sucré|laitier"),
    ("Canneberge", "TasteCollections", "canneberge",
     "canneberge acidulée, légèrement amère", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|sucré|laitier"),
    ("Poire Williams", "TasteCollections", "poire",
     "poire fondante, sucrée, délicate", "soluble eau", "naturel|vegan|halal|casher",
     "laitier|sucré|boissons"),
    ("Grenade", "TasteCollections", "grenade",
     "grenade rubis, acidulée, légèrement tannique", "soluble eau", "naturel|vegan",
     "boissons|sucré|laitier"),
    ("Mandarine", "TasteCollections", "mandarine",
     "mandarine douce, zestée, ensoleillée", "soluble eau", "naturel|vegan|halal",
     "boissons|sucré|laitier"),
    ("Litchi", "TasteCollections", "litchi",
     "litchi floral, sucré, délicat", "soluble eau", "naturel|vegan|halal",
     "boissons|sucré|laitier"),
    ("Melon", "TasteCollections", "melon",
     "melon charentais, sucré, juteux", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|sucré|laitier"),
    ("Goyave", "TasteCollections", "goyave",
     "goyave tropicale, parfumée, douce", "soluble eau", "naturel|vegan",
     "boissons|sucré|laitier"),
    ("Pastèque", "TasteCollections", "pastèque",
     "pastèque fraîche, désaltérante, légère", "soluble eau", "naturel|vegan|halal|casher",
     "boissons|sucré|laitier"),
    ("Multifruits", "TasteCollections", "multifruits",
     "mélange de fruits, équilibré, gourmand", "soluble eau", "naturel|vegan|halal",
     "boissons|sucré|laitier"),
    ("Rhubarbe", "TasteCollections", "rhubarbe",
     "rhubarbe acidulée, végétale, fraîche", "soluble eau", "naturel|vegan",
     "sucré|laitier|boissons"),
    ("Concombre", "TasteCollections", "concombre",
     "concombre frais, vert, désaltérant", "soluble eau", "naturel|vegan|sans allergène",
     "boissons|laitier"),
    ("Mirabelle", "TasteCollections", "mirabelle",
     "mirabelle dorée, sucrée, parfumée", "soluble eau", "naturel|vegan|halal",
     "sucré|laitier|boissons"),
    ("Mûre sauvage", "TasteCollections", "mûre",
     "mûre noire, fruitée, légèrement acidulée", "soluble eau", "naturel|vegan",
     "laitier|sucré|boissons"),
]


def inspiration(gamme: str, famille: str, nom: str) -> str:
    if gamme == "TasteEssentials":
        return ESSENTIALS.format(famille)
    if gamme == "TasteSolutions":
        return SOLUTIONS.format(nom)
    return COLLECTIONS


# Profil sur 5 (fruite, sucre, acidule) : valeurs FICTIVES, ecrites a la main pour rester
# coherentes avec le profil sensoriel (« acidulé » -> acidule 4 ou 5, « sucrée » -> sucre 4, une
# vanille ou un cafe ne sont pas fruites). Utilisees par POST /parcours (champ profil_sur_5).
PROFILS_SUR_5 = {
    "Citron jaune zesté": (4, 1, 3), "Citron jaune bio": (4, 2, 4), "Citron vert frais": (4, 1, 5),
    "Citron vert bio": (4, 2, 3), "Citron vert et menthe": (3, 1, 4), "Orange douce": (5, 4, 2),
    "Orange bio": (4, 3, 2), "Pamplemousse": (4, 1, 3), "Pamplemousse rose": (4, 2, 3),
    "Yuzu": (4, 2, 4), "Bergamote": (3, 1, 3), "Agrumes mélangés": (4, 2, 3),
    "Agrumes mélangés bio": (4, 2, 3), "Vanille bourbon": (1, 4, 1), "Vanille bio": (1, 4, 1),
    "Café torréfié": (1, 1, 2), "Thé vert": (1, 1, 2), "Thé noir pêche": (3, 2, 2),
    "Crème fraîche": (1, 2, 1), "Chocolat noir": (1, 2, 1), "Menthe poivrée": (1, 1, 1),
    "Menthe verte": (1, 2, 1), "Fruits rouges": (5, 3, 3), "Fraise mûre": (5, 4, 2),
    "Mangue Alphonso": (5, 4, 2), "Noix de coco": (3, 3, 1), "Gingembre": (1, 1, 2),
    "Sweetness": (1, 4, 1), "Mouthfeel": (1, 2, 1), "Saltiness": (1, 1, 1),
    "Grenadine": (3, 5, 2), "Abricot": (4, 3, 3), "Pomme verte": (4, 2, 4), "Cerise griotte": (5, 3, 3),
    "Fruit de la passion": (4, 2, 5), "Myrtille sauvage": (4, 3, 2), "Banane": (4, 4, 1),
    "Raisin muscat": (4, 4, 2), "Ananas": (4, 3, 4), "Kiwi": (4, 2, 4), "Canneberge": (3, 2, 5),
    "Poire Williams": (4, 4, 2), "Grenade": (4, 2, 4), "Mandarine": (4, 3, 3), "Litchi": (4, 4, 2),
    "Melon": (4, 4, 1), "Goyave": (4, 3, 2), "Pastèque": (4, 3, 1), "Multifruits": (4, 3, 3),
    "Rhubarbe": (3, 1, 5), "Concombre": (2, 1, 1), "Mirabelle": (4, 4, 2), "Mûre sauvage": (5, 3, 3),
}


def main() -> None:
    lignes = [dict(zip(COLONNES, (f"DEMO-{i:03d}", nom, gamme, famille, profil, forme, labels,
                                  applications, inspiration(gamme, famille, nom),
                                  *PROFILS_SUR_5[nom])))
              for i, (nom, gamme, famille, profil, forme, labels, applications)
              in enumerate(REFERENCES, 1)]
    with open(SORTIE, "w", encoding="utf-8", newline="") as fichier:
        ecrivain = csv.DictWriter(fichier, COLONNES)
        ecrivain.writeheader()
        ecrivain.writerows(lignes)
    familles = sorted({ligne["famille"] for ligne in lignes})
    meta = {
        "fichier": SORTIE.name,
        "nature": "EXEMPLE FICTIF pour la démo : codes DEMO-xxx inventés, ce ne sont pas de vraies "
                  "références Givaudan. Noms, profils, formes, labels et applications sont "
                  "illustratifs.",
        "inspiration": "Structure inspirée de sources publiques : présentations publiques des gammes "
                       "Givaudan TasteEssentials®, TasteCollections et TasteSolutions®. Aucune "
                       "donnée propriétaire.",
        "a_valider": "La répartition des familles entre TasteEssentials et TasteCollections est "
                     "une hypothèse : le document de Product « Défi 02 : les arômes du catalogue "
                     "Givaudan » n'a pas été transmis avec la demande.",
        "date_creation": DATE_CREATION,
        "date_mise_a_jour": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "script": "scripts/creer_banque_references.py",
        "licence": "Données fictives créées par l'équipe G15, libres de réutilisation pour le "
                   "hackathon.",
        "n_references": len(lignes),
        "colonnes": {
            "code": f"identifiant fictif DEMO-001 à DEMO-{len(lignes):03d}",
            "gamme": "TasteEssentials, TasteCollections ou TasteSolutions",
            "famille": "famille d'arôme ; « solution » pour les TasteSolutions",
            "profil_sensoriel": "description courte du goût",
            "forme": "soluble eau, huile ou poudre",
            "labels": "séparés par | : naturel, vegan, bio, halal, casher, sans allergène",
            "applications": "séparées par | : boissons, sucré, laitier, salé",
            "inspire_de": "référence publique d'origine (gamme et famille)",
            "profil_fruite": "FICTIF : entier de 1 à 5, écrit à la main d'après profil_sensoriel",
            "profil_sucre": "FICTIF : entier de 1 à 5, écrit à la main d'après profil_sensoriel",
            "profil_acidule": "FICTIF : entier de 1 à 5, écrit à la main d'après profil_sensoriel",
        },
        "ajouts": "DEMO-031 à DEMO-053 (01/12/2026) : références FICTIVES ajoutées pour les fruits du "
                  "parcours Product (écran Q3) qui n'avaient pas de référence, par nombre de produits "
                  "du catalogue. Noms génériques, aucune marque. Les 30 premières sont inchangées.",
        "profils_sur_5": "Valeurs fictives pour la démo (écran Q8 du parcours Product, route "
                         "POST /parcours) : ce ne sont pas des mesures sensorielles.",
        "familles": familles,
        "n_agrumes": sum(ligne["famille"] == "agrumes" for ligne in lignes),
    }
    SORTIE.with_suffix(".meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
                                               encoding="utf-8")
    print(f"{len(lignes)} références -> {SORTIE}")


if __name__ == "__main__":
    main()
