# Consignes de l’API applicative

Portée : `api/`. Lire aussi `../AGENTS.md`, le contrat `../openapi.yaml` et les
décisions dans `../docs/adr/`. Ce fichier est maintenu par les Tech leads.

## Lancer et vérifier

- Depuis la racine : `npm run dev -w api` démarre l’API NestJS sur 3000 en watch mode ; `npm run build -w api` produit `dist/main.js`.
- `npm run start:prod -w api` exécute le code compilé depuis `dist/main` ; la configuration locale vient de `api/.env`, préparé depuis `.env.example` et chargé dans `src/main.ts` via `process.loadEnvFile()`.
- GET `/api/health/live` vérifie que NestJS répond. GET `/api/health` vérifie PostgreSQL et retourne `{ status, timestamp, db }`. En développement, `db` contient la version réelle. GET `/api/questions` lit les échanges et POST `/api/questions` utilise le fournisseur IA puis insère une ligne en développement.
- `APP_MODE=public-demo` sert le build React, retire les routes de diagnostic et impose TLS vérifié pour PostgreSQL. L’ancien endpoint conversation répond 503 ; le parcours lit le cache PostgreSQL versionné. Voir l’[ADR 0011](../docs/adr/0011-deploiement.md).

## Frontières et contrat

- Les routes actuelles sont dans `src/health/`, `src/questions/`, `src/conversation/` et `src/parcours/`. Une modification de leur entrée, réponse ou code HTTP met à jour `../openapi.yaml` et les consommateurs.
- Le format d’erreur exposé est `{ error }`, préservé par le filtre global `src/shared/error.filter.ts`. Les exceptions levées par les services (`HttpException` 400/502/503/504) conservent leur statut ; le filtre ne détecte que les erreurs de body-parser, jamais le mot `JSON` seul.
- La connexion PostgreSQL utilise un `pg.Pool` partagé exposé via le token `PG_POOL` dans `src/database/database.module.ts`. Garder les paramètres SQL pour les valeurs fournies par le client ; le schéma du socle est dans `../db/init/001-schema.sql`.
- `../db/` est partagé avec la Data : coordonner les modifications du schéma et des données initiales avec les deux équipes, ainsi que la mise à jour des bases existantes. La connexion PostgreSQL du service Data reste à intégrer et à vérifier dans sa branche.
- `QuestionsService.ask()` dans `src/questions/questions.service.ts` utilise `AI_BASE_URL`, `AI_MODEL` et `AI_API_KEY`. Les erreurs du fournisseur restent distinctes de celles de PostgreSQL ; le délai IA est borné à 60 secondes et préservé pendant la lecture du corps de la réponse (`TimeoutError`/`AbortError` dans `response.json()` → 504, pas 502).
- `POST /api/conversation` relaie vers `${DATA_API_BASE_URL}/conversation` avec le contrat partagé `src/contracts/conversation.ts`. Conserver les ajouts Data, dont le guidage optionnel. Succès 200 ; réponse invalide 502 ; Data 400/422 → 422 ; panne/rate limit → 503 ; délai, y compris pendant `response.json()`, → 504. `DATA_API_TIMEOUT_MS` est borné de 1 à 120 000 ms (30 s par défaut). Aucun repli fictif ni retry automatique. Le script `../scripts/verifier-api-data.mjs` vérifie aussi le service Data séparément.
- `POST /api/parcours` relaie vers `${DATA_API_BASE_URL}/parcours` en développement. Data calcule trois recommandations sur la base des choix transmis. Le schéma partagé se trouve dans `src/contracts/parcours.ts`. Le relais filtre les propriétés hors contrat, dont les coordonnées. L’entrée invalide ou refusée par Data donne 422. Le délai `DATA_API_TIMEOUT_MS` couvre l’appel et la lecture de la réponse. Une réponse inexploitable donne 502, une indisponibilité 503 et un délai dépassé 504. En mode public, la route lit le jeu activé par PARCOURS_CACHE_VERSION. Un cache partiel indique les champs ignorés ; un parcours absent donne 200 sans recommandation. Ces deux réponses peuvent inclure les choix du parcours de démonstration recommandés par le manifeste actif ; un jeu ou une base indisponible donne 503. Aucun repli vers Python.
- `GET /api/parcours/config` fournit le mode direct ou cache et, en mode cache, les choix du manifeste actif et les goûts de sa demande précalculée. Les prix/dosages optionnels du contrat partagé ne sont jamais fabriqués par Nest. Les noms précis, profils indicatifs de la demande, conseils et repères de provenance V2.4 sont validés quand présents, et restent facultatifs pour lire V2.3 pendant le déploiement ou un rollback.
- Pour vérifier la recherche locale par embeddings, utiliser Ollama avec `bge-m3` et l’index du catalogue. Si le modèle ou l’index manque, Data calcule les résultats à la demande avec TF-IDF. Voir [Reproduire la brique Data](../data-brique/docs/reproduire.md).
- `../docs/adr/0009-api-nestjs.md` est **Acceptée** et la migration est réalisée. Toute évolution du contrat, des erreurs ou du chargement de configuration doit être documentée dans cet ADR et répercutée dans ce fichier.
- Une migration NestJS n’ajoute pas implicitement un ORM, une base ou une route métier : ces changements doivent correspondre au ticket et aux ADR concernés.
