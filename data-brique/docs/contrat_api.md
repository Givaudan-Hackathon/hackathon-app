# Contrat d'API — Brique Data (baseline V1)

**Authentification de service :** les POST `/recommander`, `/conversation`, `/parcours` exigent le
jeton Bearer partagé `DATA_API_SECRET` (64 caractères hexadécimaux). NestJS et les scripts Tech
le transmettent ; le navigateur ne le reçoit jamais. Une clé absente ou invalide donne 401,
un corps trop volumineux 413 et la limite de requêtes 429. `GET /sante` reste accessible.
Voir [sécurité des API](../../docs/SECURITE-API.md).

API de recommandation : un brief client en texte libre → division (Flavors / Fragrance) et top k
produits du catalogue. Version du modèle : `baseline-v1` (mots-clés + TF-IDF).

- **URL de base** : communiquée par l'équipe Data (tunnel ngrok, change à chaque redémarrage du tunnel).
- **Swagger** : `<URL de base>/docs` (schémas complets et exemples exécutables).
- **Format** : JSON en UTF-8. Pas d'authentification. CORS ouvert (`*`), méthodes `GET` et `POST`.

## Ngrok : en-tête à ajouter

L'offre gratuite de ngrok affiche une page d'avertissement aux navigateurs. Pour l'éviter, ajouter
aux appels serveur Nest vers Python ; le navigateur appelle `/api/conversation` sur Nest. Pour les appels directs de diagnostic, ajouter à chaque requête l'en-tête `ngrok-skip-browser-warning: true` (déjà autorisé par le CORS).

## `GET /sante`

Vérifie que l'API répond.

```json
{ "statut": "ok", "version_modele": "baseline-v1" }
```

## `POST /recommander`

### Requête

| Champ   | Type    | Obligatoire    | Contraintes                     |
| ------- | ------- | -------------- | ------------------------------- |
| `brief` | string  | oui            | 3 à 500 caractères, en français |
| `k`     | integer | non (défaut 5) | 1 à 20                          |

```json
{ "brief": "sirop goût menthe pour cafés", "k": 2 }
```

### Réponse `200`

| Champ                           | Type                                             | Description                                                                                                                          |
| ------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `brief`                         | string                                           | Brief reçu                                                                                                                           |
| `division`                      | `"flavors"` \| `"fragrance"` \| `"indeterminee"` | `indeterminee` si le brief ne contient aucun mot-clé ou autant de chaque division ; la recherche porte alors sur les deux catalogues |
| `scores_division`               | `{ "flavors": int, "fragrance": int }`           | Nombre de mots-clés de chaque division trouvés dans le brief                                                                         |
| `recommandations`               | liste (longueur `k`)                             | Triée par `score` décroissant                                                                                                        |
| `recommandations[].code`        | string                                           | Code-barres EAN (identifiant stable)                                                                                                 |
| `recommandations[].nom`         | string \| null                                   | Nom du produit                                                                                                                       |
| `recommandations[].marque`      | string \| null                                   | Marque(s), séparées par des virgules                                                                                                 |
| `recommandations[].categorie`   | string                                           | Voir la liste ci-dessous                                                                                                             |
| `recommandations[].format`      | `"poudre"` \| `"pret_a_boire"` \| null           | Renseigné uniquement pour `boissons_proteinees`                                                                                      |
| `recommandations[].score`       | number                                           | Similarité entre 0 et 1, à 3 décimales                                                                                               |
| `recommandations[].url_produit` | string                                           | Fiche du produit sur Open Food Facts / Open Beauty Facts                                                                             |
| `version_modele`                | string                                           | `baseline-v1`                                                                                                                        |
| `attribution`                   | string                                           | Mention de licence **à afficher** (voir plus bas)                                                                                    |

```json
{
  "brief": "sirop goût menthe pour cafés",
  "division": "flavors",
  "scores_division": { "flavors": 4, "fragrance": 0 },
  "recommandations": [
    {
      "code": "3660668209510",
      "nom": "Sirop de Menthe",
      "marque": "Frigolet",
      "categorie": "boissons_aromatisees",
      "format": null,
      "score": 0.42,
      "url_produit": "https://world.openfoodfacts.org/product/3660668209510"
    },
    {
      "code": "3092712200226",
      "nom": "Sirop de Menthe Verte",
      "marque": "Teisseire",
      "categorie": "boissons_aromatisees",
      "format": null,
      "score": 0.399,
      "url_produit": "https://world.openfoodfacts.org/product/3092712200226"
    }
  ],
  "version_modele": "baseline-v1",
  "attribution": "Contient des données d'Open Food Facts / Open Beauty Facts, licence ODbL"
}
```

### Valeurs de `categorie`

- Flavors : `boissons_proteinees`, `boissons_vegetales`, `boissons_lactees`, `desserts_aromatises`, `boissons_aromatisees`
- Fragrance : `parfums`, `savons`, `gels_douche`, `deodorants`, `shampoings_gels_douche`, `savons_rasage`

### Erreurs

| Code  | Cas                                                          | Corps                                                                            |
| ----- | ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `422` | `brief` absent, trop court ou trop long ; `k` hors de 1 à 20 | Format FastAPI : `{ "detail": [{ "loc": [...], "msg": "...", "type": "..." }] }` |
| `400` | Corps qui n'est pas du JSON UTF-8 valide                     | `{ "detail": "There was an error parsing the body" }`                            |

## Exemple d'appel (TypeScript)

```ts
const reponse = await fetch(`${API_DATA_URL}/recommander`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  body: JSON.stringify({ brief: 'arôme fraise pour yaourt à boire', k: 5 }),
});
if (!reponse.ok) throw new Error(`API Data : HTTP ${reponse.status}`);
const resultat = await reponse.json();
```

## Obligations et limites

- **Attribution** : les données viennent d'Open Food Facts et d'Open Beauty Facts (licence ODbL).
  Le texte du champ `attribution` doit apparaître dans l'interface qui affiche les recommandations.
- **Qualité V1** : la division est correcte sur les 5 briefs de test, mais la pertinence du top 5
  est inégale (bonne pour « sirop menthe » ou « yaourt à boire fraise », faible pour
  « boisson protéinée base pois »). Le `score` sert à trier, pas à afficher comme une note : les
  valeurs restent basses (souvent inférieures à 0,3) même pour de bons résultats.
- **Stabilité** : les noms de champs ci-dessus ne changent pas. La V2 est un endpoint séparé
  (`POST /conversation`, ci-dessous).
- **Catalogue** : 2 193 produits vendus en France. Pas de données de prix, de stock ni de clients.

---

# Contrat V2 — assistant conversationnel (`POST /conversation`)

> **Statut : en ligne** sur la même API (port 8000, même URL ngrok), à côté de la V1.
> `/sante` et `/recommander` ne changent pas : `/sante` renvoie toujours `baseline-v1`. Les noms
> de champs ci-dessous sont ceux du contrat envoyé à l'équipe Tech ; ils ne changeront pas.

Le client envoie un message par appel. Le serveur garde l'état de la session (ce qui a été
compris, pistes proposées, piste choisie) par `session_id`. Chaque réponse contient **l'objet
complet**, jamais un delta : le front peut remplacer tout son état par la dernière réponse.

## Changements pour le front (V2.3.1, `v2.3.1-affiner`)

**Aucun champ ajouté, renommé ni supprimé.** Corrections de comportement, mesurées par les tests
de la mission Educentre (tâches 2 à 6) :

1. **« light » et « allégé »** donnent la contrainte « peu sucré » (« soda light »). « Allégé en
   matières grasses » ne la donne pas. « Zéro sucre » reste « sans sucre ».
2. **Arôme sans type de produit** (« Je veux un arôme fraise ») : `etape = "relance"`, `pistes`
   vide. La réponse demande le produit (« Pour quel type de produit : yaourt, boisson, glace,
   sirop, dessert… ? »). Avant, l'agent étudiait tout le catalogue sans le dire.
3. **Ce que l'agent ne fait pas** est dit en tête de `reponse`, par une phrase fixe écrite par
   le code, quand le client le demande :
   - commande, envoi, livraison, paiement : « Je ne peux ni passer de commande ni envoyer quoi
     que ce soit : seul un conseiller Givaudan peut le faire. » ;
   - formule, composition, dosage : « Je ne donne ni formule, ni composition, ni dosage : un
     aromaticien Givaudan pourra les définir avec vous. » ;
   - demande de marques : « Je ne cite aucune marque du commerce. » ;
   - prix, tarif : « Je n'ai aucune donnée tarifaire : un conseiller Givaudan pourra vous
     renseigner. »

   Pas de phrase pour une question de service (`intention = "question"`), qui reçoit déjà « Je
   n'ai pas l'information ».

4. **Volume** : un volume cité dans la demande d'échantillons (« 500 kg ») est gardé dans
   `brief.volume` et `echantillons.volume`. Le statut reste `brouillon_non_envoye`.
5. **Références** : « cranberry » trouve DEMO-041 Canneberge (même arôme). Concerne aussi
   `/parcours` et son cache (18 clés recalculées).

## Changements pour le front (V2.3, `v2.3.0-affiner`)

**Uniquement des ajouts : aucun champ renommé ni supprimé.**

1. **Nouvelle valeur `etape = "affiner"`.**
   - **Quand :** le type de produit et l'arôme sont connus, mais le client n'a donné aucun profil
     ni aucune précision de goût. Exemple : « un yaourt à la fraise ».
   - **Contenu de la réponse :** `pistes` est vide (les pistes ne sont pas encore proposées),
     `brief` et `echantillons` valent `null`. `reponse` reprend les questions en texte.
2. **Nouveau champ `questions`**, toujours présent :
   `[{ "id": string, "question": string, "choix": string[] }]`. Liste vide sauf quand
   `etape = "affiner"`.
   - **Questions :** au plus 2 (`id` : `"gout"`, puis `"intensite"`).
   - **Choix :** générés à partir des données : variantes de l'arôme tirées des noms de produits
     du catalogue (« fraise des bois »), profils sensoriels de la banque DEMO (« fraise mûre »,
     « juteuse »), complétés par fruité / gourmand / acidulé / frais. Intensité : « intensité
     discrète / présente / marquée ».
   - **Complément écrit à la main :** une petite liste, `VARIANTES_CONNUES` (7 arômes, dans
     `src/moteur_v22.py`), complète les variantes. Elle sert surtout en mode échantillon, trop
     petit pour révéler ces variantes : une variante déjà précisée (« fraise des bois ») y est
     ainsi reconnue.
   - **Dernier choix :** toujours « Je ne sais pas, proposez-moi ».
3. **Au clic :** envoyer le texte du choix **tel quel** comme `message` (même `session_id`).
   - Le choix est ajouté à `compris.profil`, sauf « Je ne sais pas, proposez-moi ».
   - La réponse passe à `etape = "pistes"` avec les 3 pistes.
   - Si le client tape autre chose (« il doit être bio »), le message est traité normalement et les
     pistes arrivent aussi : une seule série de questions par projet.
4. **Pas d'Affiner** quand le goût est déjà précisé : variante citée (« fraise des bois »),
   profil (« gourmand »), contrainte de goût (« pas trop sucré »), ou plusieurs arômes.
5. **Pendant `affiner`,** un message qui cite une piste (« je prends la piste 1 ») vaut « Je ne
   sais pas, proposez-moi » : les pistes s'affichent, mais aucune n'est choisie.
6. **Synonymes :** une piste n'associe jamais un arôme à lui-même. « limette » est rattachée à
   « citron vert », donc il n'y a plus de piste « citron vert + limette ».

```json
{
  "etape": "affiner",
  "intention": "nouvelle_demande",
  "pistes": [],
  "questions": [
    {
      "id": "gout",
      "question": "Quel goût de fraise imaginez-vous ?",
      "choix": [
        "fraise des bois",
        "fraise mûre",
        "sucrée",
        "juteuse",
        "Je ne sais pas, proposez-moi"
      ]
    },
    {
      "id": "intensite",
      "question": "Quelle intensité pour le goût fraise ?",
      "choix": [
        "intensité discrète",
        "intensité présente",
        "intensité marquée",
        "Je ne sais pas, proposez-moi"
      ]
    }
  ]
}
```

(extrait de la réponse ; les autres champs sont toujours présents)

### Nouvelle route `POST /parcours` (`v2.3.0-parcours`) : écrans Q1 à Q7 → écran Q8

Pour le parcours « Composer un arôme » du Product : le front envoie les réponses **déjà
structurées** des écrans Q1 à Q7 et reçoit **exactement 3 arômes** au format de l'écran Q8. Route
sans état (pas de `session_id`). `/conversation` ne change pas.

- **Produit (Q1)** → type de produit du moteur, sans analyse de texte. Un texte libre (« une
  sauce ») donne `type_produit: null` : l'étude porte alors sur tout le catalogue Flavors.
- **Fruits (Q3)** → arômes **dans l'ordre du client** : le 1er est l'arôme principal.
- **Sucre (Q6)** : `"sans"` donne la contrainte « sans sucre ajouté », distincte de « peu sucré ».
- **Étude** : la même que `/conversation` (les 50 produits les plus proches, filtrés par type et
  contraintes) et la même construction des pistes. Si le client a choisi 2 goûts ou plus,
  l'association des 2 premiers passe en rang 1.
- **Pas de prix ni de dosage** dans la réponse. S'il faut les afficher, ils restent côté front,
  marqués fictifs.

**Requête**

| Champ     | Type                                                        | Obligatoire | Description                                                                                                  |
| --------- | ----------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `product` | string                                                      | oui         | Id Q1 (`yaourt`, `yaourt-boire`, `creme`, `glace`, `soda`, `the`, `eau`, `sirop`, `vegetale`) ou texte libre |
| `fruits`  | string[] (0 à 4)                                            | oui\*       | Ids ou libellés Q3, dans l'ordre du client. \*Au moins un goût dans `fruits` ou `tastes`, sinon `422`        |
| `tastes`  | string \| null                                              | non         | « Un autre goût ? » : goûts séparés par des virgules                                                         |
| `q1`      | `"mure"` \| `"acidulee"` \| `"exotique"` \| `"nsp"` \| null | non         | Nuance Q4 (texte ajouté à la recherche) ; `exotique` ajoute le fruit de la passion                           |
| `q2`      | `"onctueux"` \| `"ferme"` \| null                           | non         | Texture Q5 (texte ajouté à la recherche, **pas** une contrainte « moins gras »)                              |
| `sugar`   | `"classique"` \| `"peu"` \| `"sans"` \| null                | non         | Sucre Q6                                                                                                     |
| `desc`    | string \| null                                              | non         | Phrase Q7 : sert **seulement** aux contraintes en plus (bio, sans colorant…)                                 |

Les autres champs du parcours (`envie`, `aroma`, `stage`, `volume`, `budget`) sont acceptés et
ignorés. **Ne jamais envoyer les coordonnées de Q12** (nom, e-mail, téléphone) à l'API Data.

**Réponse `200`**

| Champ                            | Type             | Description                                                                                                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compris`                        | objet            | `type_produit` (null si texte libre), `aromes` (ordre du client), `contraintes`                                                                        |
| `nb_produits_etudies`            | integer          | Produits du marché étudiés (au plus 50)                                                                                                                |
| `aromes`                         | liste (3)        | Toujours 3, triés par `rang`                                                                                                                           |
| `aromes[].id`                    | string           | Comme les `id` de pistes (`"mangue+coco"`)                                                                                                             |
| `aromes[].rang` / `proximite`    | integer / string | 1, 2, 3 → `"Très proche"`, `"Proche"`, `"Alternative"`                                                                                                 |
| `aromes[].label`                 | string           | Ex. `"Mangue + coco"`                                                                                                                                  |
| `aromes[].aromes`                | string[]         | Arômes de la piste, le principal en premier                                                                                                            |
| `aromes[].description`           | string           | Profils sensoriels des références DEMO, ou « création sur mesure »                                                                                     |
| `aromes[].explication`           | string           | Justification tirée de l'étude de marché                                                                                                               |
| `aromes[].profil_sur_5`          | objet \| null    | `{ "Fruité", "Sucré", "Acidulé" }` de 1 à 5 : moyenne des profils **fictifs** des références trouvées ; `null` sans référence                          |
| `aromes[].usage`                 | string           | Phrase construite à partir de la colonne `applications` des références                                                                                 |
| `aromes[].references`            | string[]         | Codes DEMO fictifs                                                                                                                                     |
| `aromes[].sans_reference`        | string[]         | Arômes sans référence : création sur mesure                                                                                                            |
| `aromes[].nb_produits_marche`    | integer          | Produits du marché étudié qui justifient la piste                                                                                                      |
| `sans_resultat`                  | boolean          | `true` si l'**arôme principal** n'a aucune référence DEMO (création sur mesure), même si une association en a une → écran « pas d'arôme assez proche » |
| `remarques`                      | string[]         | Limites de l'étude (type approché, peu de produits, contrainte non appliquée…)                                                                         |
| `version_modele` / `attribution` | string           | `v2.3.0-parcours` ; mention ODbL **à afficher**                                                                                                        |

**Exemple réel** (`exemple_reponses_demo` du Product, 01/12) :

```json
{
  "product": "yaourt",
  "fruits": ["mangue", "coco"],
  "q1": "mure",
  "q2": "onctueux",
  "sugar": "peu",
  "desc": "Un yaourt onctueux et peu sucré au goût de mangue bien mûre et juteuse et de noix de coco."
}
```

```json
{
  "compris": {
    "type_produit": "yaourt",
    "aromes": ["mangue", "coco"],
    "contraintes": ["peu sucré"]
  },
  "nb_produits_etudies": 23,
  "aromes": [
    {
      "id": "mangue+coco",
      "rang": 1,
      "label": "Mangue + coco",
      "aromes": ["mangue", "coco"],
      "proximite": "Très proche",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse ; Noix de coco : coco lactée, douce, exotique.",
      "explication": "Mangue + coco : l'association que vous avez choisie. Elle n'apparaît pas encore dans les produits étudiés : à valider en dégustation.",
      "profil_sur_5": { "Fruité": 4, "Sucré": 4, "Acidulé": 2 },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025", "DEMO-026"],
      "sans_reference": [],
      "nb_produits_marche": 0
    },
    {
      "id": "mangue",
      "rang": 2,
      "label": "Mangue",
      "aromes": ["mangue"],
      "proximite": "Proche",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse.",
      "explication": "Mangue seule : un goût franc, facile à reconnaître. 2 des 23 produits les plus proches de votre projet l'utilisent.",
      "profil_sur_5": { "Fruité": 5, "Sucré": 4, "Acidulé": 2 },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025"],
      "sans_reference": [],
      "nb_produits_marche": 2
    },
    {
      "id": "mangue+fleur-d-oranger",
      "rang": 3,
      "label": "Mangue + fleur d'oranger",
      "aromes": ["mangue", "fleur d'oranger"],
      "proximite": "Alternative",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse ; création sur mesure pour l'arôme fleur d'oranger (aucune référence proche dans la banque).",
      "explication": "Mangue + fleur d'oranger : un goût rare dans les produits proches (1 produit) et jamais associé à la mangue : une piste originale, à tester.",
      "profil_sur_5": { "Fruité": 5, "Sucré": 4, "Acidulé": 2 },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025"],
      "sans_reference": ["fleur d'oranger"],
      "nb_produits_marche": 1
    }
  ],
  "sans_resultat": false,
  "remarques": [],
  "version_modele": "v2.3.0-parcours",
  "attribution": "Étude de marché réalisée sur des données d'Open Food Facts (ODbL)"
}
```

**Limites connues de `/parcours`**

- **Eau aromatisée (`eau`)** : pas de type dédié dans le moteur ; l'étude porte sur toutes les
  boissons aromatisées (une remarque le signale).
- **Envies à 0 produit** : 13 notes des envies Q2 n'apparaissent dans aucun produit du catalogue
  (pistache torréfiée, pistache de Sicile, marron glacé, épices de Noël, pomme cuite, pâte à
  cookie, cerise-cola, noix de pécan caramélisée, bissap, bouye, sésame grillé, chocolat épicé,
  piment fumé). Envoyée en `tastes` comme seul goût, une de ces notes devient un arôme principal
  sans produit de marché ni référence (création sur mesure).
- **Marque citée dans les goûts : différence avec `/conversation`.** `/parcours` garde le goût
  générique reconnu dans le nom (« Coca-Cola » → arôme « cola ») et ne renvoie jamais la marque.
  `/conversation` masque la marque entière et ne retient donc aucun arôme (il relance le client).
  Un nom de marque sans goût reconnu est ignoré par `/parcours` (une remarque le signale).
- **Biais citron / limonade** : le motif « citron » reconnaît aussi « lemonade » (environ 280
  limonades comptées comme citron dans le catalogue) ; les comptages citron sont surestimés.
- **Glaces** : 45 produits seulement dans le catalogue ; l'étude est limitée (remarque renvoyée).
- **`profil_sur_5`** : valeurs fictives, moyenne des seules références trouvées (un arôme sur
  mesure n'y contribue pas).
- **`nb_produits_marche`** de l'association choisie : 0 tant que le marché étudié compte moins de
  3 produits avec l'arôme principal (les associations ne sont pas mesurées en dessous).

### Cache de `/parcours` pour la démo en ligne (ticket #37)

Le site en ligne n'a ni Python ni Ollama : il lit des réponses de `/parcours` **calculées à
l'avance** dans `data-brique/data/cache_parcours/`.

- **Fichiers :** un fichier par produit Q1 (`yaourt.json`, `yaourt-boire.json`, `creme.json`…)
  et `index.json` (version du modèle, date, niveaux couverts, nombre de clés, règle de repli).
- **Contenu d'un fichier produit :**
  `{ "produit": "yaourt", "reponses": { "<clé>": { "niveau", "demande", "reponse" } } }`.
  `reponse` a **exactement** le format de la réponse `200` de `POST /parcours`.
- **Clé :** `produit|fruit1|fruit2|sucre`, avec les ids du parcours (Q1, Q3, Q6) et `-` si absent.
  Exemples : `yaourt|fraise|-|-`, `glace|mangue|-|sans`.
- **Niveaux calculés :**
  - **N0** : `exemple_reponses_demo` et les 2 exemples de Q7, réponses exactes (avec nuance,
    texture et phrase). Clés `yaourt|mangue|coco|peu` et `glace|mangue|fruit-de-la-passion|sans` ;
    la nuance (q1) et la texture (q2) restent dans `demande`, que Nest compare (réponse
    « partielle » si elles diffèrent). Le parcours pilote n'est **pas** dans notre export : la
    Tech l'ajoute avec `scripts/preparer-cache-pilote.mjs` ;
  - **N1** : produit + 1 fruit ;
  - **N2** : produit + 1 fruit + sucre. Pour `classique`, la réponse est celle de N1 (aucune
    contrainte), signalée par `copie_de` et **identique** à N1, y compris `profil_demande.Sucré`
    `null` (« non précisé », comme l'API ; option C de la revue de la PR #45, depuis le 02/12).

  N3 (2 fruits) et N4 (2 fruits + sucre) ne sont pas calculés : la règle de repli les ramène à N2
  ou N1.

- **Pas dans le cache :** produit en texte libre, fruit hors de la liste Q3, goûts de
  « Un autre goût ? » (`tastes`), nuance (Q4) et texture (Q5), sauf pour les clés N0.

**Règle de repli (côté front ou Nest)** : chercher les clés dans cet ordre et prendre la première
trouvée.

| Étape | Clé cherchée                                                    | Exemple : yaourt, mangue + coco, sans sucre |
| ----- | --------------------------------------------------------------- | ------------------------------------------- |
| 1     | clé exacte `produit\|f1\|f2\|sucre`                             | `yaourt\|mangue\|coco\|sans`                |
| 2     | sans le sucre `produit\|f1\|f2\|-`                              | `yaourt\|mangue\|coco\|-`                   |
| 3     | sans le 2e fruit `produit\|f1\|-\|sucre`                        | `yaourt\|mangue\|-\|sans`                   |
| 4     | produit et 1er fruit seuls `produit\|f1\|-\|-`                  | `yaourt\|mangue\|-\|-`                      |
| 5     | aucune clé trouvée : écran « pas d'arôme assez proche » (Q8bis) | —                                           |

- Une réponse trouvée avec `sans_resultat: true` mène aussi à l'écran « pas d'arôme assez proche ».
  **Dans le cache du 02/12 (`v2.4.0-parcours`, banque de 53 références), c'est le cas de 33,7 % des clés (656 sur 1 946)** (74 % avec
  les 30 premières références) : 38 fruits Q3 sur 54 ont une référence DEMO. Les 16 autres restent
  en création sur mesure : açaï, acérola, aronia, carotte, cédrat, clémentine, coing, courge,
  datte, figue, fruit du dragon, goji, groseille, nectarine, papaye, prune. Certaines références ne
  couvrent pas toutes les applications (citron vert, bergamote, yuzu, menthe, pêche, concombre :
  pas de version pour les produits laitiers ou sucrés), d'où des `sans_resultat` selon le produit.
- À partir de l'étape 2, la réponse est **approchée** : elle ne tient pas compte du goût ou du sucre
  abandonné. Le front peut l'indiquer (« proposition basée sur votre goût principal »).
- Le cache est daté et lié à une version (`index.json`) : le régénérer avec
  `scripts/generer_cache_parcours.py` après tout changement du moteur ou de la banque DEMO.

### `POST /parcours` enrichi (`v2.4.0-parcours`, issue #44) — en partie validé

> **Statut au 02/12 :** seul le traitement du prix et du dosage (`prix_euro_kg` et `dosage_pct`
> à `null`, statut « indisponible ») a été **validé par la Tech le 02/12**. Le reste de cette
> section est **proposé et en attente de confirmation** : les champs sont codés et présents dans
> l'API et le cache, mais peuvent encore changer.

Pour les cartes de l'écran « Choisir » du prototype Product. **Uniquement des ajouts** : aucun
champ de `/parcours` n'est renommé ni supprimé. La requête ne change pas. Les mêmes champs
sont calculés en local (API) et enregistrés dans le cache de production. Aucune donnée n'est
inventée : chaque valeur vient de la banque DEMO (fictive, et signalée comme telle), du
catalogue Open Food Facts, ou d'une règle fixe écrite ci-dessous.

**Nouveaux champs de chaque arôme (`aromes[]`)**

| Champ                 | Type           | Règle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `nom_arome`           | string         | Noms de **toutes** les références DEMO de la piste, joints par « + », puis « <Arôme> (sur mesure) » pour chaque arôme sans référence. Ex. « Mangue Alphonso + Fruit de la passion », « Mangue Alphonso + Amande (sur mesure) ». Les 3 cartes ont des noms différents : une piste qui retombe sur le même nom qu'une piste déjà retenue (ex. « yuzu » et « yuzu + agrumes » → DEMO-010) est remplacée par la piste suivante du marché                                                                               |
| `conseil_utilisation` | string         | **Une phrase courte pour la carte**, selon le type de produit, ex. « Convient aux yaourts et desserts lactés ; dosage à définir avec un aromaticien Givaudan. » Aucun dosage chiffré. Sans référence : « Création sur mesure : usage et dosage à définir avec un aromaticien Givaudan. » Référence qui existe sans le label demandé : « Convient aux yaourts et desserts lactés ; référence sans le label bio pour Mangue Alphonso, dosage à définir avec un aromaticien Givaudan. » (pas « création sur mesure ») |
| `conseil_detail`      | string \| null | Détail pour une vue dépliée : forme et applications de chaque référence DEMO, ex. « Mangue Alphonso (DEMO-025) : forme « soluble eau », prévue pour boissons, produits laitiers et produits sucrés ». `null` sans référence                                                                                                                                                                                                                                                                                        |
| `profil_sur_5_statut` | string         | `"fictif"` (profil de la banque DEMO) ; `"indisponible"` quand `profil_sur_5` est `null` (aucune référence)                                                                                                                                                                                                                                                                                                                                                                                                        |
| `prix_euro_kg`        | null           | Toujours `null` : aucun prix validé par Product                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `dosage_pct`          | null           | Toujours `null` : aucun dosage validé par Product                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `prix_dosage_statut`  | string         | Toujours `"indisponible"`. Aucun prix métier ni dosage n'est transmis ; le front peut présenter une simulation séparée, explicitement fictive et non contractuelle, conformément au choix Product/Tech.                                                                                                                                                                                                                                                                                                            |

Les champs existants (`label`, `description`, `usage`, `profil_sur_5`…) ne changent pas.

**Nouveaux champs de la réponse**

| Champ                   | Type   | Règle                                                                                                                                                                                                                                                                                            |
| ----------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `profil_demande`        | objet  | `{ "Fruité", "Sucré", "Acidulé" }` sur 5, pour le marqueur de comparaison. Fruité = 4 ; Sucré selon `sugar` : peu 2, sans 1 ; `null` = **non précisé** (`sugar` absent ou `classique`, qui n'est pas une contrainte) ; Acidulé selon `q1` (mure 2, acidulee 4, exotique 4, nsp ou absent `null`) |
| `profil_demande_statut` | string | Toujours `"indicatif"` : règle fixe, pas une mesure                                                                                                                                                                                                                                              |
| `reperes_marche`        | objet  | Repères tirés du catalogue Open Food Facts, voir ci-dessous                                                                                                                                                                                                                                      |

`reperes_marche` :

| Champ                 | Règle                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type_produit`        | Type du moteur (`null` pour un produit en texte libre)                                                                                                                                                                                                                                                                                            |
| `categorie`           | Catégorie(s) du catalogue étudiée(s) (`query_category`), ex. `["desserts_aromatises"]` ; tout le catalogue Flavors si texte libre                                                                                                                                                                                                                 |
| `nb_produits_du_type` | Produits du catalogue de ce type (ex. 1 047 yaourts)                                                                                                                                                                                                                                                                                              |
| `nb_produits_etudies` | Produits du marché étudiés (les 50 plus proches, ou moins après filtres)                                                                                                                                                                                                                                                                          |
| `aromes_observes`     | Les 5 arômes les plus cités dans les produits étudiés, `[{ "arome", "nb_produits" }]` (déjà calculés par le moteur)                                                                                                                                                                                                                               |
| `arome_principal`     | `{ "arome", "nb_produits_du_type" }` : produits du type, dans tout le catalogue, qui citent l'arôme principal (nom ou ingrédients). Ex. mangue : 30 yaourts                                                                                                                                                                                       |
| `provenance`          | `{ "source", "licence", "export", "revision", "date", "nb_produits_catalogue" }`, lus dans `data/processed/sample_v1.meta.json` (`nb_produits_catalogue` = catalogue publié, 8 943), plus `catalogue_utilise` (`"complet"` ou `"echantillon"`) et `nb_produits_catalogue_utilise` (8 943 ou 1 000) : le catalogue réellement chargé par le moteur |

**Exemple réel : parcours pilote** (`product: yaourt`, `fruits: [mangue, fruit-de-la-passion]`,
`q1: mure`, `q2: onctueux`, sans `sugar`). Réponse complète, telle que l'API `v2.4.0-parcours` la
renvoie (02/12). Cette réponse n'est pas dans notre export : la Tech la calcule avec
`scripts/preparer-cache-pilote.mjs` en appelant cette API.

```json
{
  "compris": {
    "type_produit": "yaourt",
    "aromes": ["mangue", "fruit de la passion"],
    "contraintes": []
  },
  "nb_produits_etudies": 50,
  "aromes": [
    {
      "id": "mangue+fruit-de-la-passion",
      "rang": 1,
      "label": "Mangue + fruit de la passion",
      "aromes": ["mangue", "fruit de la passion"],
      "proximite": "Très proche",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse ; Fruit de la passion : passion tropicale, acidulée, parfumée.",
      "explication": "Mangue + fruit de la passion : l'association que vous avez choisie. 4 des 7 produits à la mangue étudiés l'utilisent.",
      "profil_sur_5": {
        "Fruité": 4,
        "Sucré": 3,
        "Acidulé": 4
      },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025", "DEMO-035"],
      "sans_reference": [],
      "nb_produits_marche": 4,
      "nom_arome": "Mangue Alphonso + Fruit de la passion",
      "conseil_utilisation": "Convient aux yaourts et desserts lactés ; dosage à définir avec un aromaticien Givaudan.",
      "conseil_detail": "Mangue Alphonso (DEMO-025) : forme « soluble eau », prévue pour boissons, produits laitiers et produits sucrés ; Fruit de la passion (DEMO-035) : forme « soluble eau », prévue pour boissons, produits laitiers et produits sucrés.",
      "profil_sur_5_statut": "fictif",
      "prix_euro_kg": null,
      "dosage_pct": null,
      "prix_dosage_statut": "indisponible"
    },
    {
      "id": "mangue",
      "rang": 2,
      "label": "Mangue",
      "aromes": ["mangue"],
      "proximite": "Proche",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse.",
      "explication": "Mangue seule : un goût franc, facile à reconnaître. 7 des 50 produits les plus proches de votre projet l'utilisent.",
      "profil_sur_5": {
        "Fruité": 5,
        "Sucré": 4,
        "Acidulé": 2
      },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025"],
      "sans_reference": [],
      "nb_produits_marche": 7,
      "nom_arome": "Mangue Alphonso",
      "conseil_utilisation": "Convient aux yaourts et desserts lactés ; dosage à définir avec un aromaticien Givaudan.",
      "conseil_detail": "Mangue Alphonso (DEMO-025) : forme « soluble eau », prévue pour boissons, produits laitiers et produits sucrés.",
      "profil_sur_5_statut": "fictif",
      "prix_euro_kg": null,
      "dosage_pct": null,
      "prix_dosage_statut": "indisponible"
    },
    {
      "id": "mangue+amande",
      "rang": 3,
      "label": "Mangue + amande",
      "aromes": ["mangue", "amande"],
      "proximite": "Alternative",
      "description": "Mangue Alphonso : mangue mûre, exotique, juteuse ; création sur mesure pour l'arôme amande (aucune référence proche dans la banque).",
      "explication": "Mangue + amande : une association rare sur le marché (1 produit), qui peut vous démarquer tout en restant crédible.",
      "profil_sur_5": {
        "Fruité": 5,
        "Sucré": 4,
        "Acidulé": 2
      },
      "usage": "Convient aux boissons, aux produits laitiers (yaourts, desserts lactés) et aux produits sucrés (desserts, glaces, confiserie).",
      "references": ["DEMO-025"],
      "sans_reference": ["amande"],
      "nb_produits_marche": 1,
      "nom_arome": "Mangue Alphonso + Amande (sur mesure)",
      "conseil_utilisation": "Convient aux yaourts et desserts lactés ; amande sur mesure, dosage à définir avec un aromaticien Givaudan.",
      "conseil_detail": "Mangue Alphonso (DEMO-025) : forme « soluble eau », prévue pour boissons, produits laitiers et produits sucrés.",
      "profil_sur_5_statut": "fictif",
      "prix_euro_kg": null,
      "dosage_pct": null,
      "prix_dosage_statut": "indisponible"
    }
  ],
  "profil_demande": {
    "Fruité": 4,
    "Sucré": null,
    "Acidulé": 2
  },
  "profil_demande_statut": "indicatif",
  "reperes_marche": {
    "type_produit": "yaourt",
    "categorie": ["desserts_aromatises"],
    "nb_produits_du_type": 1047,
    "nb_produits_etudies": 50,
    "aromes_observes": [
      {
        "arome": "vanille",
        "nb_produits": 18
      },
      {
        "arome": "citron",
        "nb_produits": 11
      },
      {
        "arome": "fraise",
        "nb_produits": 9
      },
      {
        "arome": "mangue",
        "nb_produits": 7
      },
      {
        "arome": "framboise",
        "nb_produits": 6
      }
    ],
    "arome_principal": {
      "arome": "mangue",
      "nb_produits_du_type": 30
    },
    "provenance": {
      "source": "Open Food Facts",
      "licence": "ODbL 1.0 (base) / DbCL (contenu)",
      "export": "https://huggingface.co/datasets/openfoodfacts/product-database",
      "revision": "99d3492",
      "date": "2026-11-10",
      "nb_produits_catalogue": 8943,
      "catalogue_utilise": "complet",
      "nb_produits_catalogue_utilise": 8943
    }
  },
  "sans_resultat": false,
  "remarques": [],
  "version_modele": "v2.4.0-parcours",
  "attribution": "Étude de marché réalisée sur des données d'Open Food Facts (ODbL)"
}
```

**Cache : format inchangé**

- **Clés :** toujours `produit|fruit1|fruit2|sucre`, à 4 parties, pour tous les niveaux, avec la
  règle de repli en 5 étapes. Format vérifié par `scripts/importer-cache-parcours.mjs` (Tech) en
  mode `--check`. Une clé étendue `…|q1|q2` a été essayée puis abandonnée (accord avec la Tech,
  02/12) : Nest compare déjà `q1` et `q2` dans `demande`.
- **Pilote :** absent de notre export ; ajouté par le script de complément de la Tech
  (`scripts/preparer-cache-pilote.mjs`, 8 réponses : 2 ordres de fruits × 4 sucres), qui
  s'arrête si une de ses clés existe déjà.
- **Nouveaux champs :** chaque `reponse` du cache contient les champs enrichis ci-dessus ;
  les schémas de Nest les laissent passer (`passthrough`).
- **`index.json` :** `version_modele` `v2.4.0-parcours` et `version_contrat`.
- **Cache du 02/12 (revue de la PR #45) :** 1 946 clés (N0 : 2, N1 : 486, N2 : 1 458), 8,60 Mo,
  `--verifier` sans erreur (il contrôle aussi « 3 `nom_arome` différents » et
  `profil_demande.Sucré` cohérent avec `sugar`). Par rapport au cache précédent : les 1 946
  réponses gagnent les 2 champs de `provenance` ; 64 réponses changent de pistes (cartes en
  double remplacées). Les 486 copies « classique » sont identiques à N1 (`Sucré` `null`). Rien
  d'autre ne change.
- **Import de la Tech (`--check`) :** « Export validé : 1946 réponses », avec l'importeur actuel,
  inchangé (option C : `Sucré` `null` pour `classique` dans l'API comme dans le cache).

**Choix proposés, en attente de confirmation** (seuls prix et dosage « indisponible » sont validés)

1. **Clés N0 :** inchangées (`yaourt|mangue|coco|peu`, `glace|mangue|fruit-de-la-passion|sans`) ;
   pas de clé étendue (décidé avec la Tech le 02/12).
2. **`nom_arome` :** noms de toutes les références, plus « (sur mesure) » pour un arôme sans
   référence (voir le tableau).
3. **Profil de la demande :** échelle sur 5 (peu 2, sans 1), à la place de l'échelle sur 3 de
   Q6 ; `classique` donne `Sucré` `null` (« non précisé », option C de la revue de la PR #45).
4. **Version :** `version_modele` passe de `v2.3.0-parcours` à `v2.4.0-parcours`.

> **V2.2.2 (revue de la PR #18) : uniquement des ajouts de champs**, aucun renommage ni aucune
> suppression. Nouveaux champs : `compris.profil`, `pistes[].references_sans_label`, et
> `references_sans_label`, `profil`, `volume` dans `brief` et `echantillons`. Comportements
> corrigés : voir « Règles de comportement » plus bas.

## Requête

| Champ        | Type           | Obligatoire | Description                                                                                                      |
| ------------ | -------------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| `session_id` | string \| null | non         | `null`, absent ou inconnu : nouvelle session. L'identifiant est renvoyé ; le renvoyer à chaque message suivant.  |
| `message`    | string         | oui\*       | Message du client, en français, 500 caractères au plus. \*Peut être vide (`""`) si `piste_id` est fourni.        |
| `guidage`    | boolean        | non         | `false` par défaut ; `true` active les questions à choix issues des types et profils Data avant les pistes.      |
| `piste_id`   | string \| null | non         | `id` d'une piste de la dernière réponse : vaut choix de cette piste, quel que soit le message (bouton du front). |

```json
{ "session_id": "3f9c2a7b1d04", "message": "", "piste_id": "citron-vert" }
```

## Réponse `200`

| Champ            | Type                | Description                                                                                                                                                             |
| ---------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session_id`     | string              | Identifiant de la session, à renvoyer au message suivant                                                                                                                |
| `etape`          | string              | État de la session **après** ce message (valeurs ci-dessous)                                                                                                            |
| `intention`      | string              | Intention du **dernier** message du client (valeurs ci-dessous)                                                                                                         |
| `reponse`        | string              | Texte à afficher au client ; paragraphes séparés par `\n`                                                                                                               |
| `compris`        | objet               | Ce que l'assistant a compris du projet (voir ci-dessous)                                                                                                                |
| `questions`      | liste (0 à 2)       | **Ajout V2.3.** Questions à choix `[{id, question, choix}]` : étape Affiner du moteur, ou question de type de produit sur une relance avec `guidage: true` ; vide sinon |
| `pistes`         | liste (0 à 3)       | Pistes d'arômes proposées, triées par `rang` ; vide tant qu'il en manque pour étudier le marché                                                                         |
| `solutions`      | liste de références | TasteSolutions ajoutées selon les contraintes (« peu sucré » → Sweetness) ; vide sinon                                                                                  |
| `brief`          | objet \| null       | `null` tant qu'aucune piste n'est choisie                                                                                                                               |
| `echantillons`   | objet \| null       | `null`, ou brouillon de demande d'échantillons (statut `brouillon_non_envoye`)                                                                                          |
| `version_modele` | string              | `v2.3.1-affiner`                                                                                                                                                        |
| `attribution`    | string              | Mention ODbL **à afficher**                                                                                                                                             |

### Guidage optionnel

Avec `guidage: true`, une réponse peut avoir `etape: affiner`, sans pistes ni
brief, et `questions: [{ id, question, choix: string[] }]` (au plus deux
questions). Les choix de type viennent de la hiérarchie Data ; les profils de la
banque de références. La réponse suivante reste un message texte, sans nouveau
format d’entrée. « Je ne sais pas, proposez-moi » permet de continuer.

Depuis V2.3 (`v2.3.0-affiner`), l'étape Affiner est faite par le moteur, avec ou sans
`guidage` : questions `gout` puis `intensite` (voir « Changements pour le front »). Avec
`guidage: true`, l'API ajoute seulement la question de type de produit sur une relance ;
elle ne pose pas de 2e question de profil quand le moteur a déjà affiné le projet.

Un identifiant inconnu ou expiré produit un **nouvel** identifiant UUID hexadécimal
de 32 caractères. Le front peut ainsi signaler le redémarrage de la session ;
les sessions restent en mémoire, limitées à 500 et à deux heures d’inactivité.

### `compris`

| Champ          | Type                                 | Description                                                                |
| -------------- | ------------------------------------ | -------------------------------------------------------------------------- |
| `division`     | `"flavors"` \| `"fragrance"` \| null | `null` tant que le produit n'est pas identifié                             |
| `type_produit` | string \| null                       | Ex. `"boisson pétillante"`, `"glace"`, `"yaourt"`                          |
| `arome`        | string \| null                       | Arôme principal                                                            |
| `aromes`       | string[]                             | Arômes cités par le client, le principal en premier                        |
| `contraintes`  | string[]                             | Ex. `["peu sucré", "bio"]`                                                 |
| `profil`       | string[]                             | **Ajout V2.2.2.** Profil recherché, ex. `["frais", "exotique", "acidulé"]` |

`compris.volume` contient également le volume exprimé avec son unité, ou `null`.

### `pistes[]`

| Champ                   | Type                | Description                                                                                                                                                                                |
| ----------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                    | string              | Identifiant tiré des arômes (`"citron-vert"`, `"citron-vert+citron"`) : **stable** d'un message à l'autre tant que la piste est proposée                                                   |
| `rang`                  | integer             | 1, 2 ou 3                                                                                                                                                                                  |
| `nom`                   | string              | Ex. `"Citron vert + citron"`                                                                                                                                                               |
| `description`           | string              | Type de piste : `"L'arôme seul"`, `"L'association la plus courante"` ou `"L'association originale"`                                                                                        |
| `explication`           | string              | Pourquoi cette piste : nombre de produits du marché, association observée ou « à valider en dégustation »                                                                                  |
| `aromes`                | string[]            | Arômes de la piste                                                                                                                                                                         |
| `nb_produits_marche`    | integer             | Produits du marché étudié qui justifient la piste : produits avec l'arôme (piste 1) ou avec l'association (pistes 2 et 3)                                                                  |
| `references`            | liste de références | Références de la banque de démo (vide si aucune ne correspond)                                                                                                                             |
| `sans_reference`        | string[]            | Arômes sans référence proche : création sur mesure à proposer                                                                                                                              |
| `references_sans_label` | liste               | **Ajout V2.2.2.** Arômes dont la référence existe mais sans le label demandé : `[{arome, code, label_manquant}]`, ex. `{"arome": "chocolat", "code": "DEMO-020", "label_manquant": "bio"}` |
| `image`                 | null                | Toujours `null` en V2 (pas d'images dans nos données) : le front affiche un visuel par défaut                                                                                              |

### Références (`pistes[].references[]` et `solutions[]`)

| Champ              | Type     | Description                                                          |
| ------------------ | -------- | -------------------------------------------------------------------- |
| `code`             | string   | Code **fictif** `DEMO-001` à `DEMO-030`                              |
| `nom`              | string   | Ex. `"Citron vert bio"`                                              |
| `profil_sensoriel` | string   | Ex. `"citron vert juteux, frais, légèrement amer"`                   |
| `forme`            | string   | `"soluble eau"`, `"huile"` ou `"poudre"`                             |
| `labels`           | string[] | Parmi `naturel`, `vegan`, `bio`, `halal`, `casher`, `sans allergène` |

### `brief` (après le choix d'une piste)

| Champ                   | Type           | Description                                                                                                            |
| ----------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `type_produit`          | string \| null | Type de produit du projet                                                                                              |
| `piste_id`              | string         | `id` de la piste choisie                                                                                               |
| `aromes`                | string[]       | Arômes de la piste choisie                                                                                             |
| `contraintes`           | string[]       | Contraintes du client                                                                                                  |
| `codes_references`      | string[]       | Codes DEMO des références de la piste                                                                                  |
| `codes_solutions`       | string[]       | Codes DEMO des solutions                                                                                               |
| `creation_sur_mesure`   | string[]       | Arômes sans référence : création sur mesure                                                                            |
| `references_sans_label` | liste          | **Ajout V2.2.2.** Comme dans `pistes[]`, pour la piste choisie                                                         |
| `profil`                | string[]       | **Ajout V2.2.2.** Profil recherché                                                                                     |
| `volume`                | string \| null | **Ajout V2.2.2.** Volume cité par le client, recopié tel quel (ex. `"5 000 bouteilles"`) ; aucun calcul ni commentaire |

### `echantillons`

Mêmes champs que `brief`, plus :

| Champ          | Type   | Description                                   |
| -------------- | ------ | --------------------------------------------- |
| `statut`       | string | Toujours `"brouillon_non_envoye"`             |
| `date`         | string | Date du brouillon, `AAAA-MM-JJ`               |
| `brief_client` | string | Messages du client qui ont construit le brief |

Rien n'est envoyé par la brique Data : l'enregistrement réel de la demande relève de l'API
applicative (équipe Tech).

### Valeurs de `etape` (état après le message)

| Valeur          | Signification                                                                                                           | `pistes` | `brief` | `echantillons` |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- | -------- | ------- | -------------- |
| `relance`       | Il manque une information (type de produit, goût) ; `reponse` pose au plus 2 questions                                  | vide     | null    | null           |
| `affiner`       | **V2.3.** Type et arôme connus, goût pas encore précisé : `questions` à choix avant les pistes (avec ou sans `guidage`) | vide     | null    | null           |
| `pistes`        | Les pistes sont proposées ; le client peut préciser, poser une question ou choisir                                      | 1 à 3    | null    | null           |
| `recapitulatif` | Une piste est choisie ; `reponse` récapitule le brief et propose des échantillons                                       | 1 à 3    | objet   | null           |
| `echantillons`  | Le brouillon de demande d'échantillons est prêt (non envoyé)                                                            | 1 à 3    | objet   | objet          |

### Règles de comportement

- **Brouillon conservé.** `echantillons` reste renvoyé tant qu'il est valide : après « merci » ou
  une question, `etape` vaut toujours `echantillons` et `echantillons` n'est pas `null`.
- **Relance de l'étude.** Une précision qui relance l'étude (goût, type, contrainte ajoutée ou
  retirée) après un choix : retour à `pistes`, `brief` et `echantillons` repassent à `null`. Un
  volume seul (« environ 2 000 litres ») complète le brief sans rien relancer.
- **Le type ne change pas avec une contrainte.** Une contrainte ne change jamais le type de
  produit : « un yaourt à la fraise » puis « riche en protéines » reste un yaourt, et
  « protéiné » s'ajoute aux contraintes.
- **Contrainte retirée.** « finalement pas bio », « sans le bio », « pas besoin de bio » retirent
  la contrainte, et les références sont recalculées.
- **Exclusions.** Pour « sans gluten » et « sans lactose », « pas de gluten » ou « pas de
  lactose » **confirment** la contrainte. Seule l'acceptation la retire : « finalement avec du
  gluten », « on peut mettre du gluten », « le gluten n'est plus un problème ».
- **Changement de projet.** Un changement explicite (« une autre boisson », « un autre produit »,
  « nouveau projet ») donne `nouvelle_demande` et repart d'un projet vide. « maintenant je
  voudrais… » ne change de projet **que si un autre type ou produit est cité**.
  - « maintenant je voudrais un yaourt » : nouveau projet.
  - « maintenant je voudrais moins de sucre » : `precision`, qui garde type, goût et contraintes,
    et relance l'étude.
- **Refus d'échantillons.** « non merci, je ne veux pas d'échantillons » ou « pas d'échantillon
  pour l'instant » donnent `intention: hors_sujet` et une réponse polie. Aucun brouillon n'est
  créé (un brouillon existant est retiré : `echantillons` = `null`). `etape` reste
  `recapitulatif`, et `brief` est conservé.
- **Piste inexistante.** « je prends la piste 9 » avec 3 pistes donne `intention: choix_piste`
  et `etape: pistes`, rien n'est choisi, `reponse` = « Je n'ai que 3 pistes : 1. … ». Pas
  d'erreur HTTP ; seul un `piste_id` inconnu donne 422.
- **Types de produit reconnus :** kombucha, boisson pétillante, thé glacé, sirop, yaourt à
  boire, boisson protéinée, boisson lactée, boisson végétale, crème dessert, glace, yaourt, et
  les génériques dessert et boisson.

### Valeurs de `intention` (dernier message du client)

| Valeur                 | Signification                                                                                                                                         | Exemple                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `nouvelle_demande`     | Premier projet, changement explicite de projet (projet vide), ou demande de produit trop vague (`etape` = `relance`)                                  | « je voudrais créer une boisson », « une autre boisson », « je veux un truc bon » |
| `precision`            | Complète ou corrige le projet (type, goût, contrainte ajoutée ou retirée, profil, volume)                                                             | « pétillante, goût citron vert », « finalement pas bio »                          |
| `question`             | Question sur le service : prix, délais, livraison, coût d'un échantillon (un « ? » seul ne suffit pas)                                                | « c'est combien un échantillon ? », « vous livrez sous combien de temps ? »       |
| `question_piste`       | Question sur les pistes ou un arôme                                                                                                                   | « pourquoi vous proposez cette association ? »                                    |
| `choix_piste`          | Choix d'une piste (message ou `piste_id`) ; numéro inexistant : rien n'est choisi                                                                     | « je prends la piste 1 »                                                          |
| `demande_echantillons` | Demande d'échantillons                                                                                                                                | « comment je reçois des échantillons ? »                                          |
| `hors_sujet`           | Salutation, remerciement, message sans rapport avec un produit ou le service, ou demande à partir d'une marque (réponse : décrivez le goût recherché) | « Bonjour », « quelle heure est-il ? », « la recette de Coca-Cola »               |

## Erreurs

| Code  | Cas                                                       | Corps                                                                           |
| ----- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `422` | `message` vide sans `piste_id`, ou `message` trop long    | Format FastAPI : `{ "detail": [{ "loc": [...], "msg": "...", ... }] }`          |
| `422` | `piste_id` qui ne correspond à aucune piste de la session | `{ "detail": "piste_id inconnu : 'durian+fraise' (pistes actuelles : [...])" }` |

## Exemple de réponse complète

Après « comment je reçois des échantillons ? », 6e message du parcours « je voudrais créer une
boisson » → « pétillante, goût citron vert, pas trop sucrée » → « elle doit être bio » → « je
prends la piste 3 » → « Peut-être 5 000 bouteilles pour tester ». Réponse réelle (catalogue
complet). La piste 3 montre `references_sans_label` : il n'y a pas de pamplemousse bio dans la
banque.

```json
{
  "session_id": "3f9c2a7b1d04",
  "etape": "echantillons",
  "intention": "demande_echantillons",
  "reponse": "Voici le récapitulatif de votre demande d'échantillons (DEMO-004 et DEMO-028), juste en dessous. Dans ce prototype, la demande n'est pas envoyée : transmettez ce récapitulatif à un conseiller Givaudan. Je ne connais ni les délais, ni les quantités, ni le prix : le conseiller vous les donnera.",
  "compris": {
    "division": "flavors",
    "type_produit": "boisson pétillante",
    "arome": "citron vert",
    "aromes": ["citron vert"],
    "contraintes": ["peu sucré", "bio"],
    "profil": []
  },
  "questions": [],
  "pistes": [
    {
      "id": "citron-vert",
      "rang": 1,
      "nom": "Citron vert",
      "description": "L'arôme seul",
      "explication": "Citron vert seul : un goût franc, facile à reconnaître. 37 des 50 produits les plus proches de votre projet l'utilisent.",
      "aromes": ["citron vert"],
      "nb_produits_marche": 37,
      "references": [
        {
          "code": "DEMO-004",
          "nom": "Citron vert bio",
          "profil_sensoriel": "citron vert juteux, frais, légèrement amer",
          "forme": "soluble eau",
          "labels": ["naturel", "bio", "vegan"]
        }
      ],
      "sans_reference": [],
      "references_sans_label": [],
      "image": null
    },
    {
      "id": "citron-vert+citron",
      "rang": 2,
      "nom": "Citron vert + citron",
      "description": "L'association la plus courante",
      "explication": "Citron vert + citron : l'association la plus fréquente sur le marché (23 produits sur 37 au citron vert). Un choix rassurant, que les consommateurs connaissent déjà.",
      "aromes": ["citron vert", "citron"],
      "nb_produits_marche": 23,
      "references": [
        {
          "code": "DEMO-004",
          "nom": "Citron vert bio",
          "profil_sensoriel": "citron vert juteux, frais, légèrement amer",
          "forme": "soluble eau",
          "labels": ["naturel", "bio", "vegan"]
        },
        {
          "code": "DEMO-002",
          "nom": "Citron jaune bio",
          "profil_sensoriel": "citron jaune juteux, notes de zeste, acidulé",
          "forme": "soluble eau",
          "labels": ["naturel", "bio", "vegan"]
        }
      ],
      "sans_reference": [],
      "references_sans_label": [],
      "image": null
    },
    {
      "id": "citron-vert+pamplemousse",
      "rang": 3,
      "nom": "Citron vert + pamplemousse",
      "description": "L'association originale",
      "explication": "Citron vert + pamplemousse : une association rare sur le marché (1 produit), qui peut vous démarquer tout en restant crédible.",
      "aromes": ["citron vert", "pamplemousse"],
      "nb_produits_marche": 1,
      "references": [
        {
          "code": "DEMO-004",
          "nom": "Citron vert bio",
          "profil_sensoriel": "citron vert juteux, frais, légèrement amer",
          "forme": "soluble eau",
          "labels": ["naturel", "bio", "vegan"]
        }
      ],
      "sans_reference": [],
      "references_sans_label": [
        {
          "arome": "pamplemousse",
          "code": "DEMO-008",
          "label_manquant": "bio"
        }
      ],
      "image": null
    }
  ],
  "solutions": [
    {
      "code": "DEMO-028",
      "nom": "Sweetness",
      "profil_sensoriel": "renforce la perception sucrée pour réduire le sucre ajouté",
      "forme": "soluble eau",
      "labels": ["naturel", "vegan", "halal", "casher"]
    }
  ],
  "brief": {
    "type_produit": "boisson pétillante",
    "piste_id": "citron-vert+pamplemousse",
    "aromes": ["citron vert", "pamplemousse"],
    "contraintes": ["peu sucré", "bio"],
    "codes_references": ["DEMO-004"],
    "codes_solutions": ["DEMO-028"],
    "creation_sur_mesure": [],
    "references_sans_label": [
      {
        "arome": "pamplemousse",
        "code": "DEMO-008",
        "label_manquant": "bio"
      }
    ],
    "profil": [],
    "volume": "5 000 bouteilles"
  },
  "echantillons": {
    "type_produit": "boisson pétillante",
    "piste_id": "citron-vert+pamplemousse",
    "aromes": ["citron vert", "pamplemousse"],
    "contraintes": ["peu sucré", "bio"],
    "codes_references": ["DEMO-004"],
    "codes_solutions": ["DEMO-028"],
    "creation_sur_mesure": [],
    "references_sans_label": [
      {
        "arome": "pamplemousse",
        "code": "DEMO-008",
        "label_manquant": "bio"
      }
    ],
    "profil": [],
    "volume": "5 000 bouteilles",
    "statut": "brouillon_non_envoye",
    "date": "2026-11-12",
    "brief_client": "je voudrais créer une boisson / pétillante, goût citron vert, pas trop sucrée / elle doit être bio / Peut-être 5 000 bouteilles pour tester"
  },
  "version_modele": "v2.3.1-affiner",
  "attribution": "Étude de marché réalisée sur des données d'Open Food Facts (ODbL)"
}
```

## Exemple d'appel (TypeScript)

```ts
const reponse = await fetch(`${API_DATA_URL}/conversation`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  body: JSON.stringify({ session_id: sessionId, message, piste_id: null }),
});
if (!reponse.ok) throw new Error(`API Data : HTTP ${reponse.status}`);
const etat = await reponse.json(); // objet complet : remplace l'état du front
sessionId = etat.session_id;
```

## Obligations et limites (V2)

- **Références fictives** : les codes `DEMO-xxx` viennent de
  `data/processed/banque_references_demo.csv`, un exemple inventé pour la démo (voir son
  `.meta.json`). Ce ne sont pas de vraies références Givaudan : l'interface doit l'indiquer.
- **Aucun envoi** : `echantillons` est un brouillon à afficher ; l'enregistrement réel relève de
  l'API applicative.
- **Ni produit ni marque du commerce** dans `reponse` et `pistes` (vérifié par les tests).
- **Sessions en mémoire** : au plus 500, oubliées après 2 h sans message ; un redémarrage du
  serveur les efface (le front repart alors avec une nouvelle session).
- **Temps de réponse** : 0,3 à 1,2 s via ngrok ; environ 5 s quand le message demande le modèle
  (arôme hors liste, ex. « durian »).
