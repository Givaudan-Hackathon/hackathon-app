# Relancer l'API Data sur son poste (ticket #29)

Guide pour un membre de l'équipe Tech qui veut relancer seul l'API Data (port 8000), les deux
applis Streamlit de démonstration (ports 8501 et 8502) et le cache de `/parcours`.

Toutes les commandes ci-dessous ont été **relancées le 2026-12-02** sur une **copie neuve** du
dépôt (`git clone`, branche `feature/data-parcours`, commit `85fd4c3`), sous Windows 11 avec
Git Bash. Deux exceptions, signalées à leur place : l'indexation complète du catalogue (environ
1 h, seulement son démarrage a été vérifié) et ngrok (non relancé). Les équivalents macOS / Linux
sont indiqués, mais n'ont pas été testés.

## 1. Version évaluée et poste de référence

| Élément                 | Valeur                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Branche, commit         | `feature/data-parcours`, `85fd4c3` (PR #45)                                             |
| `POST /conversation`    | `version_modele` = `v2.3.1-affiner`                                                     |
| `POST /parcours`        | `version_modele` = `v2.4.0-parcours` (champs enrichis de l'issue #44)                   |
| `/sante`                | renvoie toujours `baseline-v1` (contrat V1 inchangé)                                    |
| Poste                   | Intel Core i5-13420H (8 cœurs, 12 threads), 15,6 Go de RAM, Windows 11 Pro              |
| GPU                     | aucun utilisé (Intel UHD intégré ; Ollama tourne sur le CPU)                            |
| Python                  | 3.12.10                                                                                 |
| Ollama                  | 0.40.19                                                                                 |
| Modèles (`ollama list`) | `llama3.2:3b` (ID `a80c4f17acd5`, 2,0 Go) ; `bge-m3:latest` (ID `790764642607`, 1,2 Go) |

Temps mesurés sur ce poste le 2026-12-02 (copie neuve, catalogue complet indexé) :

| Mesure                                                       | Temps                                           |
| ------------------------------------------------------------ | ----------------------------------------------- |
| Installation des dépendances (`venv` + `pip install`)        | 5 min                                           |
| Vecteurs de l'échantillon (1 000 produits Flavors)           | 6,7 min                                         |
| Vecteurs du catalogue complet (8 943 produits)               | environ 54 min (mesuré le 2026-11-12)           |
| 1er démarrage de l'API (crée les vecteurs de la banque DEMO) | 42 s                                            |
| `POST /conversation` « un yaourt à la fraise »               | 2,7 s                                           |
| `POST /parcours` (parcours pilote)                           | 2,9 s                                           |
| `pytest` (151 tests)                                         | 5 min                                           |
| `benchmark/valider_30_cas.py`                                | 3 min                                           |
| `generer_cache_parcours.py --verifier` (1 946 clés)          | 45 s                                            |
| Régénération complète du cache (N0, N1, N2)                  | environ 50 min (2,2 s par réponse ; 2026-12-02) |

## 2. Prérequis

- **Python 3.12** (testé : 3.12.10). Sous Windows, le lanceur `py -3.12` doit fonctionner.
- **Ollama** 0.40.x, lancé (`http://127.0.0.1:11434`), avec les deux modèles :

  ```bash
  ollama pull llama3.2:3b
  ollama pull bge-m3
  ollama list          # vérifier les ID : llama3.2:3b a80c4f17acd5, bge-m3 790764642607
  ```

  Si Ollama n'est pas lancé, l'API répond quand même, en mode dégradé : règles et TF-IDF, sans
  llama3.2:3b ni bge-m3.

- **RAM :** 8 Go au minimum ; 16 Go conseillés. Les deux modèles occupent environ 4 Go en
  mémoire. Fermer les applications lourdes : des instances d'Orange Data Mining ouvertes ont
  déjà fait échouer bge-m3 (« unable to allocate CPU buffer »).
- **Disque :** environ 5 Go en tout :
  - modèles Ollama : 3,2 Go ;
  - environnement Python : 845 Mo ;
  - données, cache de `/parcours` (8,5 Mo) et vecteurs : environ 200 Mo, dont 37 Mo pour les
    vecteurs du catalogue complet.
- **Windows :** cloner dans un chemin **court** (ex. `C:\Users\<vous>\hackathon-app`). Dans un
  dossier trop profond, `pip install` échoue sur un fichier de `jupyter` (limite de 260
  caractères des chemins Windows). Solution de rechange : activer les chemins longs de Windows.
- **Optionnel :** ngrok, pour exposer l'API au front.

## 3. Installation

```bash
git clone --branch feature/data-parcours https://github.com/Givaudan-Hackathon/hackathon-app.git
cd hackathon-app/data-brique

# Windows (Git Bash ou PowerShell)
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt

# macOS / Linux (non testé)
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Le service HTTP nécessite désormais le secret partagé DATA_API_SECRET. Depuis la racine,
`node scripts/configurer-secret-data.mjs` crée le fichier `.env` ignoré par Git.
Ne jamais versionner le secret ni les tokens ngrok. Voir [sécurité des API](../../docs/SECURITE-API.md).

## 4. Données et vecteurs

Les données sont **dans le dépôt** :

- l'échantillon `data/processed/sample_v1.csv` et ses métadonnées `sample_v1.meta.json`
  (source, licence, révision : elles alimentent `reperes_marche.provenance` de `/parcours`) ;
- le catalogue Flavors complet `data/processed/catalogue_complet/flavors_catalogue_complet.csv`
  (8 943 produits) ;
- la banque de références fictives `data/processed/banque_references_demo.csv` ;
- le cache de `/parcours`, `data/cache_parcours/` (voir la section 7).

Aucun téléchargement n'est nécessaire.

Les **vecteurs bge-m3** ne sont pas versionnés (`benchmark/cache/` est ignoré par git). Trois
options :

1. **Catalogue complet (recommandé, c'est la version évaluée) :** environ 1 h, avec reprise si
   le script est interrompu.

   ```bash
   .venv/Scripts/python scripts/indexer_catalogue_complet.py
   ```

   Résultat : `benchmark/cache/bge-m3_complet.npz` (37 Mo). L'API l'utilise automatiquement
   au démarrage suivant. Le 2026-12-02, seul le démarrage du script a été vérifié sur la copie
   neuve (« 8943 produits, reprise a 0 ») ; le fichier de 37 Mo a ensuite été copié depuis un
   poste où il avait été calculé le 2026-11-12, avec les mêmes données.

2. **Repli : échantillon** (1 000 produits Flavors) :

   ```bash
   .venv/Scripts/python -c "from src.moteur_v2 import MoteurV2; MoteurV2().indexer()"
   ```

   Durée : 6,7 min. Résultat : `benchmark/cache/bge-m3.npz` (4 Mo). L'API l'utilise quand les
   vecteurs complets sont absents.

3. **Sans vecteurs :** l'API fonctionne quand même. La recherche passe par le TF-IDF de
   l'échantillon. Les études de marché portent alors sur moins de produits, et les choix
   proposés par Affiner sont moins riches.

**Quel catalogue est chargé ?** `POST /parcours` le dit dans
`reperes_marche.provenance.catalogue_utilise` (`complet` ou `echantillon`) et
`nb_produits_catalogue_utilise` (8 943 ou 1 000). `nb_produits_catalogue` reste le catalogue
publié (8 943). Les chiffres du marché (`nb_produits_du_type`, `aromes_observes`…) et le cache de
`/parcours` ne correspondent à la version évaluée qu'avec le catalogue `complet`. Avec
l'échantillon, le test `test_pilote_enrichi` est sauté (« catalogue « echantillon » chargé : les
chiffres exacts du pilote ne valent qu'avec le catalogue complet… ») et la validation des 30 cas
ne retrouve pas 26/30.

Les autres fichiers de `benchmark/cache/` (vecteurs de la banque DEMO, vocabulaire d'arômes) se
créent tout seuls au premier démarrage de l'API (d'où les 42 s du 1er démarrage).

## 5. Lancement

Depuis `data-brique/`, une commande par terminal :

```bash
# API Data (port 8000) : passer par python -m uvicorn, pas par .venv/Scripts/uvicorn.exe
.venv/Scripts/python -m uvicorn api.main:app --env-file ../.env --host 127.0.0.1 --port 8000

# Appli de test du contrat V2 (port 8501)
.venv/Scripts/streamlit run demo_streamlit.py --server.port 8501 --server.headless true

# Appli « parcours » Givaudan AI Challenge (port 8502)
.venv/Scripts/streamlit run demo_parcours.py --server.port 8502 --server.headless true

# Optionnel : exposer l'API au front (le token ngrok reste sur votre poste ; non relancé ici)
ngrok http 8000
```

`--server.headless true` évite que Streamlit demande une adresse e-mail dans le terminal au
premier lancement ; ouvrir ensuite http://127.0.0.1:8501 et http://127.0.0.1:8502 dans le
navigateur.

Swagger : http://127.0.0.1:8000/docs. Les deux applis Streamlit appellent l'API sur
`http://127.0.0.1:8000`, ou sur l'adresse donnée dans la variable `API_DATA_URL`. Toutes deux
utilisent `POST /conversation` ; `POST /parcours` n'a pas d'appli Streamlit (le front Product
l'appelle directement, ou lit le cache).

Routes de l'API :

| Route                | Rôle                                                                           | `version_modele`  |
| -------------------- | ------------------------------------------------------------------------------ | ----------------- |
| `GET /sante`         | l'API répond                                                                   | `baseline-v1`     |
| `POST /recommander`  | contrat V1 : brief → top produits                                              | `baseline-v1`     |
| `POST /conversation` | assistant V2 : un message → étape, questions, pistes, brief, échantillons      | `v2.3.1-affiner`  |
| `POST /parcours`     | parcours Product : réponses Q1 à Q7 → 3 arômes (écran Q8), champs enrichis #44 | `v2.4.0-parcours` |

Le détail des champs est dans [contrat_api.md](contrat_api.md).

## 6. Vérifications

Chaque bloc ci-dessous a été relancé le 2026-12-02 sur la copie neuve ; le résultat obtenu est
indiqué après `->`.

```bash
# Charger le secret sans l'afficher (Git Bash/WSL, depuis data-brique/).
export DATA_API_SECRET="$(node --env-file=../.env -p 'process.env.DATA_API_SECRET')"

# 1. l'API répond
curl -s http://127.0.0.1:8000/sante
# -> {"statut":"ok","version_modele":"baseline-v1"}

# 2. une conversation : « un yaourt à la fraise » -> etape "affiner" avec des questions
curl -s -X POST http://127.0.0.1:8000/conversation \
  -H "Authorization: Bearer $DATA_API_SECRET" \
  -H "Content-Type: application/json; charset=utf-8" \
  --data-binary @- <<'EOF'
{"session_id": null, "message": "un yaourt à la fraise"}
EOF
# -> "etape":"affiner", questions "gout" et "intensite" (dernier choix « Je ne sais pas, proposez-moi »),
#    "version_modele":"v2.3.1-affiner"

# 3. le parcours pilote : yaourt, mangue + fruit de la passion, mûre, onctueux
curl -s -X POST http://127.0.0.1:8000/parcours \
  -H "Authorization: Bearer $DATA_API_SECRET" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'EOF'
{"product": "yaourt", "fruits": ["mangue", "fruit-de-la-passion"], "q1": "mure", "q2": "onctueux"}
EOF
# -> 3 arômes : « Mangue Alphonso + Fruit de la passion », « Mangue Alphonso »,
#    « Mangue Alphonso + Amande (sur mesure) » ; prix_euro_kg et dosage_pct null ;
#    reperes_marche.nb_produits_du_type 1047 ; "version_modele":"v2.4.0-parcours".
#    Le pilote n'est pas dans notre cache : la Tech l'ajoute avec scripts/preparer-cache-pilote.mjs.

# 4. les tests (151 au 2026-12-02 après la revue de la PR #45 ; 137 sur la copie neuve de 85fd4c3)
.venv/Scripts/python -m pytest -q
# -> 151 passed (avec l'échantillon : test_pilote_enrichi et test_cache_egal_api sont sautés)

# 5. la validation sur les 30 cas de référence (catalogue complet indexé requis pour retrouver 26/30)
.venv/Scripts/python benchmark/valider_30_cas.py
# -> Cas réussis : 26/30
```

La validation réécrit `docs/validation_30_cas.md` et `benchmark/sorties/validation_30_cas.csv`
(les temps changent à chaque passage) : ne pas les committer si les verdicts n'ont pas changé.

Les deux applis Streamlit ont été lancées sur la copie neuve (page servie, `/_stcore/health`
répond `ok`) et exécutées sans navigateur avec `streamlit.testing` : aucune exception, et le
message « un yaourt à la fraise » reçoit la réponse de l'API dans `demo_streamlit.py`.

**Windows :** un corps JSON avec des accents passé directement en argument de `curl` (`-d
'{"message": "un yaourt à la fraise"}'`) peut être réencodé par Git Bash ou PowerShell, et
l'API répond alors 400. Envoyer le corps depuis un fichier UTF-8 (`--data-binary @corps.json`)
ou depuis l'entrée standard comme ci-dessus. Un front qui utilise `fetch` n'est pas concerné.

## 7. Cache de `/parcours` (`data/cache_parcours/`)

Le site en ligne n'a ni Python ni Ollama : il lit les réponses de `/parcours` calculées à
l'avance. Le cache est **versionné** : rien à faire pour l'utiliser. Format des clés et règle de
repli : voir [contrat_api.md](contrat_api.md).

État au 2026-12-02 : `v2.4.0-parcours`, 1 946 clés à 4 parties (N0 : 2, N1 : 486,
N2 : 1 458), 8,60 Mo, 33,7 % de `sans_resultat`. Le parcours pilote n'y est pas : la Tech
l'ajoute avec `scripts/preparer-cache-pilote.mjs` (voir `docs/CACHE-PARCOURS.md` à la racine).

Avant de livrer un cache, vérifier qu'il passe l'import de la Tech en mode validation (aucune
écriture en base ; depuis la racine du dépôt, après `npm ci`) :

```bash
node scripts/importer-cache-parcours.mjs --version <version> --check
# -> Export validé : 1946 réponses, modèle v2.4.0-parcours, SHA-256 …
```

Le script a besoin du JSON du parcours Product, **non versionné** : copier
`parcours_product_2026-12-01.json` dans `docs/` avant toute commande, y compris `--verifier`.
Sans ce fichier, le script s'arrête avec « … introuvable : copier le JSON du Product (non
versionné) à cet endroit. »

```bash
# contrôles : 3 arômes aux noms différents, prix et dosage null, Sucré cohérent, aucune marque
.venv/Scripts/python scripts/generer_cache_parcours.py --verifier
# -> 1946 clés · 8.60 Mo · sans_resultat 656 (33.7 %) · erreurs 0

# durée et taille estimées de N3 et N4 (non calculés)
.venv/Scripts/python scripts/generer_cache_parcours.py --estimer
# -> N3 : 25 758 clés, ~15,7 h, ~112 Mo ; N4 : 77 274 clés, ~47 h, ~336 Mo

# calcul de N0, N1, N2 (reprend où il s'est arrêté)
.venv/Scripts/python scripts/generer_cache_parcours.py
# -> sur un cache complet : « 0 à calculer » pour chaque niveau, puis index.json réécrit (3 s)
```

**Attention :** le script **saute les clés déjà présentes**. Après un changement du moteur, de
la banque DEMO ou du contrat, supprimer d'abord les fichiers du cache
(`rm data/cache_parcours/*.json`), puis relancer le calcul (environ 50 min), puis `--verifier`.
`index.json` donne la version du modèle (`version_modele`) et du contrat (`version_contrat`).

## 8. Problèmes connus

| Symptôme                                                     | Cause et solution                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `pip install` : « No such file or directory … django-stubs » | Chemin trop long sous Windows : cloner plus près de la racine (`C:\Users\<vous>\…`).                                     |
| `.venv/Scripts/uvicorn.exe` refusé ou introuvable            | Lancer `.venv/Scripts/python -m uvicorn …` (section 5).                                                                  |
| Réponses lentes (5 s et plus) sur chaque message             | Modèles non préchargés, ou autre programme gourmand en mémoire : attendre le premier message, fermer les applis lourdes. |
| `"version_modele"` correct mais pistes pauvres               | Vecteurs absents : lancer l'indexation (section 4).                                                                      |
| bge-m3 : erreur 500 « unable to allocate CPU buffer »        | Mémoire insuffisante : fermer des applications (ex. Orange Data Mining), relancer Ollama.                                |
| `/sante` répond `baseline-v1`                                | Normal : c'est le contrat V1. Les versions V2 sont dans `version_modele` de `/conversation` et `/parcours`.              |
| `generer_cache_parcours.py` : « … introuvable »              | JSON du parcours Product absent (non versionné) : le copier dans `docs/` (section 7).                                    |
| Cache régénéré mais anciennes valeurs                        | Le script saute les clés existantes : supprimer `data/cache_parcours/*.json` avant de relancer (section 7).              |
