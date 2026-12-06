# Hackathon HETIC × Givaudan 2026 — Équipe 15

## Démonstration publique

**https://hackathon-app-tftf.onrender.com/**

## Présentation

« Composer un arôme » est un configurateur destiné aux petits clients
souhaitant définir un projet d’arômes alimentaires, obtenir des
recommandations et préparer une demande d’échantillon.

L’équipe comprend **deux Tech leads, deux Data et deux Product**.

## Architecture technique

| Composant | Technologie |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind |
| Backend | NestJS |
| Data / IA | Python, FastAPI |
| Base de données | PostgreSQL |
| Hébergement | Render |
| Base distante | Neon |
| Conteneurisation | Docker |
| CI | GitHub Actions |

En développement, NestJS communique avec le moteur Python.
En production, React et NestJS sont servis depuis une seule image
Docker et les recommandations sont récupérées dans PostgreSQL.

Les décisions architecturales sont documentées dans le
[journal des ADR](docs/adr/README.md).

## Cache IA

Les recommandations sont précalculées par le moteur Data,
exportées en JSON, validées puis importées dans PostgreSQL.

NestJS recherche une réponse compatible avec les choix de
l’utilisateur. Trois situations sont possibles :

- Correspondance exacte.
- Correspondance partielle signalée à l’utilisateur.
- Absence de résultat compatible.

Le cache est versionné via `PARCOURS_CACHE_VERSION`.
Aucune inférence dynamique n’est exécutée en mode public.

Voir [la documentation du cache](docs/CACHE-PARCOURS.md).

## Arbitrages et faisabilité

Notre objectif est un déploiement public autonome avec un
budget cible d’hébergement de 0 €.

| Arbitrage | Justification |
| --- | --- |
| Render et Neon | Infrastructure gratuite et indépendante des postes locaux |
| Image Docker unique | Simplifier le déploiement et le rollback |
| Cache IA précalculé | Limiter les besoins en CPU et RAM |
| Parcours guidé | Maîtriser les paramètres transmis au moteur |
| Demande d’échantillon simulée | Absence d’intégration commerciale réelle |

## Limites du prototype

- Couverture non exhaustive du cache IA.
- Absence d’inférence dynamique en production.
- Mise en veille de l’hébergement gratuit.
- Références, paiement et demande d’échantillon simulés.
- Absence de transmission au commercial.
- Absence de persistance des demandes clients.
- Validation métier des recommandations à poursuivre.


## Démarrage automatique de la démonstration

Docker Desktop doit être démarré. Depuis la racine, sans installer Node ou Python
sur le poste pour exécuter les services. Générer d’abord la clé partagée depuis
un poste équipé de Node 24 (ou dans WSL) :

```bash
node scripts/configurer-secret-data.mjs
docker compose up
```

La première exécution construit les images et installe les dépendances. Puis
ouvrir http://localhost:5173 ; Swagger Python : http://localhost:8000/docs.
Compose attend PostgreSQL et Python, démarre Nest, puis React. Le front utilise
`http://api:3000` dans le réseau Docker et Nest appelle `http://data:8000`.
`docker compose ps` affiche leur état. Après modification des sources :
`docker compose up --build`. Ctrl+C arrête les services ; `docker compose down`
retire les conteneurs sans effacer `db/data/`.

Libérer les ports 5173, 3000 et 8000 si des serveurs locaux tournent déjà, ou
utiliser `WEB_PORT=5187 API_PORT=3187 DATA_PORT=8187 docker compose up`.
Les fichiers `.env` locaux et les sauvegardes sont exclus des images. Le fichier
`.env` racine contient le secret commun injecté uniquement à NestJS et Python.
Les ports de développement sont publiés sur 127.0.0.1. Voir [sécurité des API](docs/SECURITE-API.md).

Le service Python et son catalogue sont réels. Sans Ollama disponible à
`host.docker.internal:11434`, il utilise son moteur de repli : aucun modèle LLM
n’est téléchargé automatiquement. `OLLAMA_URL` permet de fournir un autre serveur.
Les références DEMO, le paiement de 10 € et le dépôt sont fictifs ; aucune demande
n’est enregistrée en base ou envoyée au commercial. PostgreSQL reste utilisé
par les routes de diagnostic `/api/health` et `/api/questions`.

Le service `dev` avec `sleep infinity` est réservé au profil `devcontainer` ;
VS Code le démarre explicitement avec `db` via `runServices`.
Le tag `m2` publié sur `0283185` précède ce changement : il ne sera pas déplacé
sans validation de la nouvelle version, avant le passage de l’équipe.

## Image de production — essai local

L’image Node 24 sert React et l’API NestJS depuis une seule origine. Elle
utilise une connexion PostgreSQL avec TLS vérifié. Renseigner `DATABASE_URL`
et `PARCOURS_CACHE_VERSION` dans l’environnement avant de lancer le conteneur.

```bash
docker build -f Dockerfile.production -t hackathon-app:production .
docker run --rm -p 127.0.0.1:3080:3000 --env DATABASE_URL \
  --env PARCOURS_CACHE_VERSION hackathon-app:production
```

Ouvrir http://localhost:3080. `GET /api/health/live` répond sans solliciter
PostgreSQL et sert de sonde Render. `GET /api/health` vérifie la connexion
PostgreSQL. Le mode public lit le cache précalculé pour `POST /api/parcours`.
L’ancien endpoint conversation reste indisponible en mode public.
Initialiser le schéma, importer et activer le jeu selon la
[procédure de préparation du cache](docs/CACHE-PARCOURS.md), puis consulter les
[décisions de déploiement](docs/adr/0011-deploiement.md) et de
[cache conversationnel](docs/adr/0012-cache-conversationnel.md).

### Vérifier la connexion à Neon en local

Pour un essai local, copier la chaîne de connexion depuis le bouton
**Connect** dans la console Neon et l’affecter à `DATABASE_URL` dans
`.env.local` à la racine, avec `PARCOURS_CACHE_VERSION`. NestJS utilise cette variable avec le pool
PostgreSQL existant en mode public.

```bash
npm run build
APP_MODE=public-demo PORT=3080 \
  node --env-file=.env.local api/dist/main.js
```

Dans un autre terminal, `curl --fail http://127.0.0.1:3080/api/health` vérifie
la connexion à Neon par une requête SQL. Dans Render, renseigner la même
variable dans l’environnement du service.

## Prototype client React

Le parcours « Composer un arôme » reprend la composition visuelle du prototype
Product dans React. Il guide le client du choix du produit jusqu’à la demande
simulée. React envoie les choix à `POST /api/parcours`. En développement, NestJS
relaie vers Python et valide la réponse avec le contrat Zod partagé
`api/src/contracts/parcours.ts`. Les coordonnées restent dans le navigateur.

Dans l’écran Résultats, le site affiche les recommandations, l’attribution et
les limites de l’étude renvoyées par Data. En production, la provenance et la
couverture exacte ou partielle sont indiquées ; une demande hors cache est
orientée vers la modification du projet, sans appel IA ni recommandation fictive.

Le mode par défaut est connecté. Renseigner `DATA_API_BASE_URL` dans `api/.env`
à partir de son exemple, générer le secret partagé via
`node scripts/configurer-secret-data.mjs` à la racine, puis démarrer Python, PostgreSQL et les deux workspaces.
Voir la [documentation Data](data-brique/docs/reproduire.md) pour utiliser
Ollama avec le modèle d’embeddings et l’index du catalogue.

```bash
# Dans un terminal, depuis data-brique/ (environnement Python séparé)
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn api.main:app --env-file ../.env --host 127.0.0.1 --port 8000
```

```bash
# Dans un autre terminal, depuis la racine (PostgreSQL pour le socle)
npm ci
npm run dev
```

Ouvrir http://localhost:5173. `web/.env.example` décrit le proxy Vite vers Nest.
La configuration explicite `VITE_CONVERSATION_MODE=demo` charge l’ancien atelier
conversationnel simulé. La demande d’échantillon du parcours « Composer un
arôme » reste une simulation. Recharger la page réinitialise le projet.

Le test technique historique est accessible à http://localhost:5173/diagnostic.html
et requiert l’API NestJS/PostgreSQL démarrée. Le build produit les deux pages.
La préparation Compose et le tag `m2` sont suivis dans le
[ticket #21](https://github.com/Givaudan-Hackathon/hackathon-app/issues/21) : ce
parcours connecté ne prouve pas encore la persistance des demandes dans PostgreSQL.

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

`npm test` exécute les tests unitaires NestJS et les tests métier du front.

Pour les vérifications navigateur, installer le Chromium Playwright et ses
bibliothèques système dans l’environnement de test, puis lancer `npm run test:e2e`.
Les tests contrôlés couvrent les formats 1440 et 360 px, la composition animée
et statique, les pannes HTTP et la reprise. Le scénario réel s’exécute sur les trois services
déjà démarrés : `GIVAUDAN_LIVE_URL=http://127.0.0.1:5173 npx playwright test
--config web/playwright.live.config.ts`. Il contacte Python, qui peut utiliser
son moteur de repli si Ollama est absent ; ce test ne mesure pas la qualité du LLM. Les captures et traces restent
sous `.scratch/qa/`. Les validations Product et la revue restent humaines.
Si le prototype est déjà ouvert sur 5173, utiliser
`GIVAUDAN_TEST_PORT=5184 npm run test:e2e` pour tester cette copie séparément.

## Organisation des composants

```text
web/                     Prototype React/Tailwind et dépendances npm du front
api/                     API NestJS et dépendances npm du back
  src/main.ts            Bootstrap NestJS et préfixe /api
  src/app.module.ts      Modules Database, Health, Questions et Conversation
  src/conversation/      POST /api/conversation, relais vers Python
  src/contracts/         Contrat Zod partagé avec React
  src/database/          Pool PostgreSQL partagé
  src/health/            GET /api/health
  src/questions/         GET|POST /api/questions et fournisseur IA
  src/shared/            Filtre d’erreurs { error }
data-brique/             Service Python/FastAPI relié via Nest
  api/                   API FastAPI
  src/                   Moteur Python
  notebooks/             Expérimentations
  scripts/               Préparation des données
  tests/                 Tests Python
  data/                  Échantillons utilisés par le moteur
db/                      PostgreSQL commun aux Data et aux Tech leads
  init/                  Schéma SQL et données initiales partagés
scripts/                 Vérifications transversales
docs/adr/                Décisions et alternatives
.github/                 CI, formulaires et responsabilités de revue
.devcontainer/           Environnement de référence
compose.yaml             Dev container et PostgreSQL actuels
openapi.yaml             Contrat des opérations de l’API actuelle
AGENTS.md                Instructions adaptées aux assistants de code
```

La base PostgreSQL définie par `db/` et `compose.yaml` est commune à l’API
applicative et au service Data. Les Data et les Tech leads coordonnent ses
évolutions de schéma et ses données initiales ; les responsabilités de revue
sont partagées. Chaque environnement de développement démarre son instance
locale via Compose. La connexion du service Data à cette base reste à intégrer
et à vérifier dans sa branche.

Chaque service conserve ses dépendances. Les workspaces npm ne remplacent pas
l’environnement virtuel Python. Les rôles servent à répartir les responsabilités
et les revues ; les dossiers correspondent aux composants.

Les consignes des assistants suivent la même organisation :

```text
AGENTS.md                  Règles communes au dépôt
web/AGENTS.md              Consignes de l’interface, maintenues par les Tech leads
api/AGENTS.md              Consignes de l’API, maintenues par les Tech leads
data-brique/AGENTS.md      À rédiger et maintenir par les Data dans leur branche
```

Le fichier racine donne le contexte et les règles partagées. Chaque fichier local
précise les chemins, commandes et contraintes de son composant, sans recopier le
README ni les ADR. Les modifications du fichier Data sont relues par l’équipe
`data` via CODEOWNERS ; cette règle de revue ne crée pas de droits d’accès séparés.

## Démarrer le socle existant

Prérequis : Git, Docker Desktop, VS Code et Dev Containers. Sous Windows,
utiliser le système de fichiers Linux de WSL. L’image de référence fournit
Node 24, npm 11 et le client PostgreSQL 17.

1. Cloner le dépôt, puis ouvrir son dossier dans VS Code.
2. Lancer **Dev Containers: Reopen in Container**. L’installation automatique
   exécute `npm ci` et crée `api/.env` depuis `api/.env.example` seulement si le
   fichier est absent. Après une modification du conteneur ou de Compose,
   utiliser **Dev Containers: Rebuild Container**.
3. Dans le terminal du conteneur, à la racine :

   ```bash
   node scripts/configurer-secret-data.mjs
   npm run dev
   ```

Ouvrir [le diagnostic API](http://localhost:5173/diagnostic.html). Il doit afficher l’état de l’API,
la version PostgreSQL et les derniers échanges. Les ports 3000 et 5173 sont
transférés par VS Code ; vérifier l’onglet **Ports** si nécessaire. Ctrl+C arrête
les serveurs. `npm run dev -w api` et `npm run dev -w web` les lancent séparément.

Pour utiliser le formulaire IA, démarrer Ollama sur l’hôte et installer le modèle
indiqué dans `api/.env`. Le conteneur utilise `host.docker.internal` pour joindre
l’hôte. Consulter le [guide IA](docs/IA.md). Les secrets et la configuration locale
restent dans `api/.env`, ignoré par Git.

```bash
curl --fail http://localhost:3000/api/health
curl --fail http://localhost:3000/api/questions
npm run lint
npm run format:check
npm run build
```

Le [contrat OpenAPI](openapi.yaml), référencé par l’[ADR 0010](docs/adr/0010-contrat-openapi.md),
décrit les routes réellement implémentées. Une migration de framework doit
préserver ce contrat ou rendre ses changements explicites.

`db/init/` n’est exécuté qu’à l’initialisation de PostgreSQL : changer un script
ne modifie pas une base existante. Les données locales sont dans `db/data/`,
ignoré par Git. Voir le [guide PostgreSQL](docs/BASE-DE-DONNEES.md).

Après préparation du secret, le Compose démarre automatiquement la démonstration avec `docker compose up`.
Le dev container conserve le lancement manuel pour le travail de développement.

## Travail avec la Data

Les sources Data sont fusionnées dans `data-brique/`. Le service expose
`/sante`, `/recommander` et `/conversation`, avec son propre environnement
Python. Son [contrat conversationnel](data-brique/docs/contrat_api.md) décrit
les snapshots, les étapes et les brouillons renvoyés au front.
Le script suivant vérifie un service Data déjà lancé :

```bash
node --env-file=.env scripts/verifier-api-data.mjs http://127.0.0.1:8000
```

Les résultats de l’essai et la procédure de reproduction sont dans le ticket #13.
Le [ticket #31](https://github.com/Givaudan-Hackathon/hackathon-app/issues/31)
porte le relais Nest vers Python ; #32 porte son consommateur React, regroupé
dans la PR #28 avec l’atelier #33. Le
[Spike #12](https://github.com/Givaudan-Hackathon/hackathon-app/issues/12)
conserve l’étude initiale. Les dépendances et tests Python restent séparés
des workspaces npm. Le démarrage commun relève de #21.

## Collaboration et historique du jalon m1

Une branche par ticket part de `develop`, puis une PR relue vise `develop`.
Les protections de branche et le check `qualite` restent applicables. Le tableau
[Hackathon](https://github.com/orgs/Givaudan-Hackathon/projects/1), ses critères
Ready/Done et le cycle ticket → PR sont décrits dans le
[guide du tableau](docs/TABLEAU-HACKATHON.md).

Pour m1, vérifier au commit retenu : au moins deux ADR dont un sur un composant,
`AGENTS.md` à la racine d’au moins 400 octets, un fichier OpenAPI et un ADR qui le
cite. Le Project doit contenir au moins trois tickets, être lié au dépôt et
lisible par `evaluation`. Fusionner les livrables et vérifier la CI avant de
publier le tag sur le `develop` retenu. La date limite est le 10 novembre à 18 h,
heure de Paris ; cette PR ne crée pas le tag et ne vaut pas acceptation des ADR
proposés. [Consignes d’évaluation](https://learn.glassworks.tech/fullstack-setup/hackathon/evaluation).

## Livraison M3

La finalisation du projet est suivie dans
[l’issue #53](https://github.com/Givaudan-Hackathon/hackathon-app/issues/53).

Le tag `m3` doit correspondre au commit final validé et déployé.

### Documentation de livraison

- [Architecture Web](docs/ARCHITECTURE-WEB.md)
- [Déploiement](docs/adr/0011-deploiement.md)
- [Cache IA](docs/adr/0012-cache-conversationnel.md)
- [Préparation du cache](docs/CACHE-PARCOURS.md)
- [Sécurité des API](docs/SECURITE-API.md)
- [Contrat OpenAPI](openapi.yaml)

### Vérification de la production

```bash
curl --fail https://hackathon-app-tftf.onrender.com/api/health/live
curl --fail https://hackathon-app-tftf.onrender.com/api/health
```
