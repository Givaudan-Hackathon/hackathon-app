"""Parcours « Composer un arôme » (écrans Q1 à Q7 du Product) -> 3 arômes au format de l'écran Q8.

Le front envoie les réponses déjà structurées : il n'y a pas d'analyse de texte pour le produit ni
pour les fruits. On réutilise l'étude de marché V2.2 (les 50 produits les plus proches, filtrés par
type et contraintes) et la construction des pistes V2.1, puis on ajoute les champs de Q8 à partir de
la banque DEMO (profil sur 5 FICTIF, usage tiré de la colonne applications).

Ce module ne change rien à /conversation : il n'utilise que des fonctions publiques du moteur et le
paramètre optionnel motifs_contraintes de MoteurV22.etude.
"""
import json
import re
from pathlib import Path

from src.moteur_v1 import normaliser
from src.moteur_v2 import extraire_aromes
from src.moteur_v22 import (_CONTRAINTES, _TYPES, CONTRAINTES, BanqueReferences, MoteurV22,
                            NomsDuCommerce, a_la, extraire_contraintes, id_piste)

VERSION_PARCOURS = "v2.4.0-parcours"
META_CATALOGUE = Path(__file__).resolve().parents[1] / "data" / "processed" / "sample_v1.meta.json"

# Q1 (id du parcours) -> type de produit du moteur. L'eau aromatisée n'a pas de type dédié dans le
# moteur : l'étude porte sur toutes les boissons aromatisées (limite connue, voir cas C05).
PRODUITS = {"yaourt": "yaourt", "yaourt-boire": "yaourt à boire", "creme": "crème dessert",
            "glace": "glace", "soda": "boisson pétillante", "the": "thé glacé", "eau": "boisson",
            "sirop": "sirop", "vegetale": "boisson végétale"}
LIBELLES_PRODUITS = {"eau": "eau aromatisée"}

# Q3 : id de fruit du parcours -> libellé (les libellés sont aussi acceptés tels quels)
FRUITS_Q3 = {
    "citron-vert": "citron vert", "citron": "citron", "orange-sanguine": "orange sanguine",
    "orange": "orange", "pamplemousse": "pamplemousse", "mandarine": "mandarine",
    "clementine": "clémentine", "yuzu": "yuzu", "bergamote": "bergamote", "cedrat": "cédrat",
    "combava": "combava", "agrumes": "agrumes", "fraise": "fraise", "framboise": "framboise",
    "cerise": "cerise", "myrtille": "myrtille", "cassis": "cassis", "groseille": "groseille",
    "mure": "mûre", "canneberge": "canneberge", "acai": "açaï", "goji": "goji", "aronia": "aronia",
    "fruits-rouges": "fruits rouges", "peche": "pêche", "nectarine": "nectarine",
    "abricot": "abricot", "prune": "prune", "mirabelle": "mirabelle", "pomme": "pomme",
    "poire": "poire", "coing": "coing", "raisin": "raisin", "mangue": "mangue",
    "ananas": "ananas", "fruit-de-la-passion": "fruit de la passion", "banane": "banane",
    "coco": "coco", "litchi": "litchi", "goyave": "goyave", "papaye": "papaye", "kiwi": "kiwi",
    "grenade": "grenade", "fruit-du-dragon": "fruit du dragon", "acerola": "acérola",
    "fruits-exotiques": "fruits exotiques", "pasteque": "pastèque", "melon": "melon",
    "figue": "figue", "datte": "datte", "concombre": "concombre", "carotte": "carotte",
    "courge": "courge", "rhubarbe": "rhubarbe", "grenadine": "grenadine",
    "multifruits": "multifruits", "menthe": "menthe",
}
# Q4 (nuance) : texte ajouté à la recherche ; « exotique » ajoute le fruit de la passion (Q4.ajoute_fruit)
NUANCES = {"mure": "bien mûre et juteuse", "acidulee": "vive et acidulée", "exotique": "exotique"}
TEXTURES = {"onctueux": "onctueux", "ferme": "ferme"}
# Q6 : « sans » reste « sans sucre ajouté », distinct de « peu sucré »
SUCRES = {"classique": None, "peu": "peu sucré", "sans": "sans sucre ajouté"}
SANS_SUCRE_AJOUTE = (re.compile(r"sans sucres? ajoute"),
                     re.compile(r"no-added-sugar|without-added-sugar|sans sucres? ajoute|no-sugar"
                                r"|sugar-free|without-sugar|unsweetened|sans sucre|zero sucre"))
MOTIFS_CONTRAINTES = {**_CONTRAINTES, "sans sucre ajouté": SANS_SUCRE_AJOUTE}
CONTRAINTES_SUCRE = {"peu sucré", "sans sucre", "sans sucre ajouté"}

PROXIMITES = {1: "Très proche", 2: "Proche", 3: "Alternative"}
USAGES = {"laitier": "aux produits laitiers (yaourts, desserts lactés)",
          "sucré": "aux produits sucrés (desserts, glaces, confiserie)",
          "boissons": "aux boissons", "salé": "aux produits salés"}
# conseil_utilisation (une phrase courte pour la carte), selon l'application du type de produit
USAGES_COURTS = {"laitier": "aux yaourts et desserts lactés", "sucré": "aux desserts, glaces et confiseries",
                 "boissons": "aux boissons", "salé": "aux produits salés"}
APPLICATIONS = {"laitier": "produits laitiers", "sucré": "produits sucrés", "boissons": "boissons",
                "salé": "produits salés"}
DOSAGE = "dosage à définir avec un aromaticien Givaudan."
# profil_demande (issue #44) : règle fixe, indicative ; Fruité vaut toujours 4. Sucré : « classique »
# (sucré comme d'habitude) n'est pas une contrainte -> null (« non précisé »), comme sans sugar
# (option C de la revue de la PR #45 : la copie « classique » du cache reste identique à N1)
SUCRE_SUR_5 = {"peu": 2, "sans": 1}
ACIDULE_SUR_5 = {"mure": 2, "acidulee": 4, "exotique": 4}
NB_AROMES_OBSERVES = 5
# pistes candidates examinées au plus pour trouver 3 cartes aux nom_arome différents
CANDIDATS_MAX = 12
# repli si le marché étudié ne fournit pas assez d'arômes : les plus présents du catalogue Flavors
AROMES_COURANTS = ["vanille", "citron", "chocolat", "fraise"]


def _canonique(gout: str) -> str | None:
    """Libellé ou id du parcours -> arôme du moteur (« Noix de coco » -> « coco »)."""
    texte = gout.strip()
    if not texte:
        return None
    texte = FRUITS_Q3.get(normaliser(texte).replace(" ", "-"), texte)
    trouves = extraire_aromes(texte)
    return trouves[0] if trouves else texte.lower()


def _phrase_et(elements: list[str]) -> str:
    return elements[0] if len(elements) == 1 else ", ".join(elements[:-1]) + " et " + elements[-1]


class Parcours:
    """Calcul des 3 arômes de l'écran Q8 ; une instance partagée par l'API (sans état de session)."""

    def __init__(self, moteur: MoteurV22, noms: NomsDuCommerce, banque: BanqueReferences | None = None):
        self.moteur, self.noms = moteur, noms
        self.banque = banque or BanqueReferences(moteur)
        self.lignes = self.banque.df.set_index("code")
        self._comptes: dict = {}
        self._meta_catalogue: dict | None = None

    # --- 1. Réponses Q1-Q7 -> projet ------------------------------------------------------------

    def projet(self, product: str, fruits: list[str], tastes: str | None, q1: str | None,
               q2: str | None, sugar: str | None, desc: str | None) -> dict:
        remarques = []
        cle = normaliser(product).replace(" ", "-")
        type_produit = PRODUITS.get(cle)
        libelle = LIBELLES_PRODUITS.get(cle) or type_produit
        if cle == "eau":
            remarques.append("Eau aromatisée : pas encore de type dédié, l'étude porte sur toutes les "
                             "boissons aromatisées.")
        if type_produit is None:
            libelle = None if self.noms.trouves(product) else product.strip()
            remarques.append("Produit hors de la liste : l'étude porte sur tout le catalogue Flavors.")

        aromes, marque = [], False
        gouts = list(fruits) + [t for t in re.split(r"[,;/+]| et ", tastes or "") if t.strip()]
        for gout in gouts:
            arome = _canonique(gout)
            if not arome:
                continue
            if not extraire_aromes(arome) and self.noms.trouves(arome):
                marque = True  # nom de marque ou de produit du commerce : jamais repris
                continue
            if arome not in aromes:
                aromes.append(arome)
        if q1 == "exotique" and "fruit de la passion" not in aromes:
            aromes.append("fruit de la passion")
        if marque:
            remarques.append("Un nom de marque ou de produit du commerce a été ignoré.")

        contraintes = [SUCRES[sugar]] if SUCRES.get(sugar) else []
        if desc:  # contraintes en plus seulement : le sucre vient de Q6, la texture de Q5
            texte = re.sub(r"\bonctu\w*", " ", normaliser(desc))
            contraintes += [c for c in extraire_contraintes(texte)
                            if c not in CONTRAINTES_SUCRE and c not in contraintes]
        return {"type": type_produit, "libelle": libelle, "aromes": aromes, "q1": q1, "sugar": sugar,
                "nuance": NUANCES.get(q1 or ""), "texture": TEXTURES.get(q2 or ""),
                "contraintes": contraintes, "remarques": remarques}

    # --- 2. Étude de marché et pistes existantes -> 3 arômes -------------------------------------

    def _application(self, type_produit: str | None) -> str | None:
        return _TYPES[type_produit][3] if type_produit in _TYPES else None

    def _labels(self, contraintes: list[str]) -> list[str]:
        return [CONTRAINTES[c][2] for c in contraintes if c in CONTRAINTES and CONTRAINTES[c][2]]

    def _profil(self, codes: list[str]) -> dict | None:
        if not codes:
            return None
        lignes = self.lignes.loc[codes, ["profil_fruite", "profil_sucre", "profil_acidule"]].astype(int)
        moyenne = lignes.mean().round().astype(int)
        return {"Fruité": int(moyenne["profil_fruite"]), "Sucré": int(moyenne["profil_sucre"]),
                "Acidulé": int(moyenne["profil_acidule"])}

    def _usage(self, codes: list[str]) -> str:
        applications = []
        for code in codes:
            for a in self.lignes.loc[code, "applications"].split("|"):
                if a in USAGES and USAGES[a] not in applications:
                    applications.append(USAGES[a])
        if not applications:
            return "Création sur mesure : l'usage sera défini avec un aromaticien."
        return f"Convient {_phrase_et(applications)}."

    def _nom_arome(self, trouve: dict) -> str:
        """Noms de toutes les références de la piste, puis « <arôme> (sur mesure) » pour chaque arôme
        sans référence : les 3 cartes ont ainsi des noms différents."""
        noms = [r["nom"] for r in trouve["references"]]
        noms += [f"{s['nom']} (sans {', '.join(s['labels_manquants'])})" for s in trouve.get("sans_label", [])]
        noms += [f"{a[0].upper()}{a[1:]} (sur mesure)" for a in trouve["manquants"]]
        return " + ".join(noms)

    def _conseil(self, codes: list[str], manquants: list[str], sans_label: list[dict],
                 application: str | None) -> str:
        """Une phrase courte pour la carte ; jamais de dosage chiffré. Une référence qui existe sans
        le label demandé n'est pas une création sur mesure : on dit quel label manque."""
        if not codes and not sans_label:
            return f"Création sur mesure : usage et {DOSAGE}"
        if application in USAGES_COURTS:  # les références sont déjà filtrées sur cette application
            debut = f"Convient {USAGES_COURTS[application]}"
        else:
            apps = {a for c in codes for a in self.lignes.loc[c, "applications"].split("|")}
            apps |= {a for r in sans_label for a in self.lignes.loc[r["code"], "applications"].split("|")}
            usages = [USAGES_COURTS[a] for a in USAGES_COURTS if a in apps]
            debut = f"Convient {_phrase_et(usages)}" if usages else "Usage à valider avec un aromaticien Givaudan"
        precisions = [f"référence sans le label {_phrase_et(r['labels_manquants'])} pour {r['nom']}"
                      for r in sans_label]
        if manquants:
            precisions.append(f"{_phrase_et(manquants)} sur mesure")
        return f"{debut} ; " + "".join(f"{x}, " for x in precisions) + DOSAGE

    def _conseil_detail(self, codes: list[str]) -> str | None:
        """Forme et applications de chaque référence DEMO (fictives) ; null sans référence."""
        morceaux = []
        for code in codes:
            ligne = self.lignes.loc[code]
            apps = [APPLICATIONS[a] for a in ligne["applications"].split("|") if a in APPLICATIONS]
            morceaux.append(f"{ligne['nom']} ({code}) : forme « {ligne['forme']} », prévue pour "
                            f"{_phrase_et(apps) if apps else 'un usage à définir'}")
        return " ; ".join(morceaux) + "." if morceaux else None

    def _nb_avec_arome(self, type_produit: str | None, arome: str) -> tuple[int, int]:
        """(produits du type dans le catalogue Flavors, dont ceux qui citent l'arôme dans le nom ou
        les ingrédients) ; tout le catalogue pour un produit en texte libre. Mis en cache."""
        cle = (type_produit, arome)
        if cle not in self._comptes:
            df = self.moteur.flavors
            if type_produit in _TYPES:
                df = df[self.moteur.masque_type(df, type_produit)]
            textes = df["product_name"].fillna("") + " | " + df["ingredients_text"].fillna("")
            n = sum(arome in self.moteur.aromes_du_texte(t) for t in textes)
            self._comptes[cle] = (len(df), int(n))
        return self._comptes[cle]

    def _reperes(self, type_produit: str | None, principal: str, marche: dict) -> dict:
        frequence = marche.get("frequence", {})
        observes = sorted(frequence.items(), key=lambda x: (-x[1], x[0]))[:NB_AROMES_OBSERVES]
        nb_type, nb_principal = self._nb_avec_arome(type_produit, principal)
        categories = (_TYPES[type_produit][2] if type_produit in _TYPES
                      else set(self.moteur.flavors["query_category"].dropna()))
        meta = self._meta()
        return {"type_produit": type_produit, "categorie": sorted(categories),
                "nb_produits_du_type": nb_type,
                "nb_produits_etudies": int(marche.get("nb_produits_analyses") or 0),
                "aromes_observes": [{"arome": a, "nb_produits": int(n)} for a, n in observes],
                "arome_principal": {"arome": principal, "nb_produits_du_type": nb_principal},
                "provenance": {"source": "Open Food Facts", "licence": meta["licence"],
                               "export": meta["export"], "revision": meta["revision_export"][:7],
                               "date": meta["date_constitution"][:10],
                               "nb_produits_catalogue": int(meta["n_catalogue_flavors"]),
                               # catalogue réellement utilisé par le moteur : « complet » si ses
                               # vecteurs bge-m3 existent, sinon « echantillon » (1 000 produits)
                               "catalogue_utilise": self.moteur.catalogue,
                               "nb_produits_catalogue_utilise": len(self.moteur.flavors)}}

    def _meta(self) -> dict:
        if self._meta_catalogue is None:
            self._meta_catalogue = json.loads(META_CATALOGUE.read_text(encoding="utf-8"))
        return self._meta_catalogue

    def _description(self, references: list[dict], sans_reference: list[str], sans_label: list[dict]) -> str:
        morceaux = [f"{r['nom']} : {r['profil_sensoriel']}" for r in references]
        if sans_reference:
            morceaux.append(f"création sur mesure pour l'arôme {_phrase_et(sans_reference)} "
                            "(aucune référence proche dans la banque)")
        morceaux.extend(f"label absent ({_phrase_et(r['labels_manquants'])}) pour {r['nom']}"
                        for r in sans_label)
        if not morceaux:
            return "Aucune référence compatible dans la banque."
        texte = " ; ".join(morceaux)
        return texte[0].upper() + texte[1:] + "."

    def _choix_client(self, aromes: list[str], marche: dict) -> dict:
        """Piste « votre association » : l'arôme principal et le 2e goût choisi par le client."""
        principal, second = aromes[0], aromes[1]
        n_principal = marche.get("nb_avec_arome_principal") or 0
        n = dict(marche.get("associations", [])).get(second, 0)
        explication = (f"{principal.capitalize()} + {second} : l'association que vous avez choisie. "
                       + (f"{n} des {n_principal} produits {a_la(principal)} étudiés l'utilisent."
                          if n else "Elle n'apparaît pas encore dans les produits étudiés : "
                                    "à valider en dégustation."))
        return {"aromes": [principal, second], "nb_produits": n, "explication": explication}

    def _completer(self, pistes: list[dict], principal: str, marche: dict, nombre: int = 3) -> list[dict]:
        """Pistes complétées jusqu'à `nombre` : association avec les arômes les plus présents du
        marché étudié, puis du catalogue (non observée : à valider en dégustation)."""
        frequence = marche.get("frequence", {})
        candidats = sorted(frequence, key=lambda a: (-frequence[a], a)) + AROMES_COURANTS
        deja = {id_piste(p["aromes"]) for p in pistes}
        for autre in candidats:
            if len(pistes) >= nombre:
                break
            if autre == principal or id_piste([principal, autre]) in deja:
                continue
            n = frequence.get(autre, 0)
            pistes.append({"aromes": [principal, autre], "nb_produits": n,
                           "explication": (f"{principal.capitalize()} + {autre} : le goût {autre} est "
                                           f"présent dans {n} des produits étudiés. Association à "
                                           "valider en dégustation." if n else
                                           f"{principal.capitalize()} + {autre} : une association "
                                           "courante dans le catalogue, à valider en dégustation.")})
            deja.add(id_piste([principal, autre]))
        return pistes

    def aromes(self, projet: dict) -> dict:
        aromes = projet["aromes"]
        principal = aromes[0]
        requete = " ".join(m for m in [projet["libelle"], "goût " + " ".join(aromes), projet["nuance"],
                                       projet["texture"], *projet["contraintes"]] if m)
        etude = self.moteur.etude("flavors", principal, projet["type"], requete, projet["contraintes"],
                                  motifs_contraintes=MOTIFS_CONTRAINTES)
        marche, principal = etude["marche"], etude["arome"]
        pistes = [{"aromes": list(p["aromes"]), "nb_produits": int(p.get("nb_produits") or 0),
                   "explication": p["explication"]} for p in etude["pistes"]]
        if len(aromes) > 1 and aromes[1] != principal:  # le choix du client passe en premier
            choix = self._choix_client([principal, aromes[1]], marche)
            pistes = [choix] + [p for p in pistes if id_piste(p["aromes"]) != id_piste(choix["aromes"])]
        # candidats dans l'ordre habituel (les 3 premières pistes, puis les suivantes du marché)
        candidats = self._completer(pistes[:3], principal, marche, nombre=CANDIDATS_MAX)

        application, labels = self._application(projet["type"]), self._labels(projet["contraintes"])
        retenues, ecartees, noms = [], [], set()
        for p in candidats:
            if len(retenues) == 3:
                break
            trouve = self.banque.chercher(p["aromes"], application, labels)
            # une piste qui retombe sur les mêmes références qu'une piste déjà retenue (même
            # nom_arome, ex. « yuzu » et « yuzu + agrumes » -> DEMO-010) laisse la place à la suivante
            nom = self._nom_arome(trouve)
            (ecartees if nom in noms else retenues).append((p, trouve))
            noms.add(nom)
        retenues += ecartees[:3 - len(retenues)]  # garde-fou : toujours 3 cartes

        resultat = []
        for rang, (p, trouve) in enumerate(retenues, 1):
            codes = [r["code"] for r in trouve["references"]]
            resultat.append({
                "id": id_piste(p["aromes"]), "rang": rang,
                "label": " + ".join(p["aromes"])[0].upper() + " + ".join(p["aromes"])[1:],
                "aromes": p["aromes"], "proximite": PROXIMITES[rang],
                "description": self._description(trouve["references"], trouve["manquants"], trouve["sans_label"]),
                "explication": p["explication"], "profil_sur_5": self._profil(codes),
                "usage": self._usage(codes), "references": codes,
                "sans_reference": trouve["manquants"], "nb_produits_marche": p["nb_produits"],
                "nom_arome": self._nom_arome(trouve),
                "conseil_utilisation": self._conseil(codes, trouve["manquants"], trouve["sans_label"],
                                                     application),
                "conseil_detail": self._conseil_detail(codes),
                "profil_sur_5_statut": "fictif" if codes else "indisponible",
                "prix_euro_kg": None, "dosage_pct": None, "prix_dosage_statut": "indisponible"})

        remarques = list(projet["remarques"])
        bilan_type = marche.get("type")
        if bilan_type and bilan_type["produits_du_type"] < 50:
            remarques.append(f"Le catalogue ne compte que {bilan_type['produits_du_type']} produits de "
                             "ce type : l'étude est limitée.")
        for b in marche.get("contraintes", []):
            if not b["appliquee"]:
                remarques.append(f"Contrainte « {b['contrainte']} » non appliquée à l'étude : {b['raison']}.")
        return {"compris": {"type_produit": projet["type"], "aromes": [principal] + aromes[1:],
                            "contraintes": projet["contraintes"]},
                "nb_produits_etudies": int(marche.get("nb_produits_analyses") or 0),
                "aromes": resultat,
                "profil_demande": {"Fruité": 4, "Sucré": SUCRE_SUR_5.get(projet.get("sugar") or ""),
                                   "Acidulé": ACIDULE_SUR_5.get(projet.get("q1") or "")},
                "profil_demande_statut": "indicatif",
                "reperes_marche": self._reperes(projet["type"], principal, marche),
                "sans_resultat": self.sur_mesure(principal, application, labels),
                "remarques": remarques}

    def sur_mesure(self, principal: str, application: str | None, labels: list[str]) -> bool:
        """Règle stricte de sans_resultat : l'arôme principal n'a aucune référence DEMO (création sur
        mesure), même si une association des 3 arômes en a une (« aronia + vanille »). Une référence
        qui existe sans le label demandé compte comme une référence."""
        return principal in self.banque.chercher([principal], application, labels)["manquants"]

