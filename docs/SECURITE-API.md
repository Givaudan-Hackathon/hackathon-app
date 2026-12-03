# Sécurité des API de démonstration

## Deux modes ; deux frontières

- **Développement :** React passe par NestJS, qui appelle FastAPI avec une
  authentification de service. Les trois services restent locaux. Le secret
  ne transite jamais vers React, ne doit pas porter un préfixe `VITE_` et
  n'est jamais fourni dans une URL. Le service Data refuse la clé absente ou
  incorrecte. Les appels distants nécessitent HTTPS ; HTTP est réservé au
  réseau Docker local (hôte `data`) et aux adresses de boucle locale.
- **Production publique :** React et NestJS partagent une origine. Python
  n'est pas déployé et le secret Data n'est donc pas nécessaire sur Render.
  NestJS lit uniquement le cache Neon par le rôle lecteur. Le mode public
  et la version du cache sont obligatoires ; aucun repli vers l'IA.

## Préparer le local

Avec Node 24, dans la racine du dépôt :

```bash
node scripts/configurer-secret-data.mjs
docker compose up --build
```

La commande crée une valeur aléatoire de 32 octets dans le fichier ignoré
`.env` ou l'ajoute sans écraser les autres paramètres. Elle ne l'affiche pas
et ne change pas une clé déjà configurée. Compose injecte la même valeur dans
NestJS et FastAPI uniquement. Ne pas partager ce fichier, ni utiliser la clé
d'un autre environnement. Pour un démarrage sans Docker : voir le README.
Pour un service Data distant, configurer le même secret dans les environnements
serveur via un canal autorisé et utiliser son URL HTTPS ; ne pas exposer les
ports de développement sur le réseau local.

## Valeurs NestJS

| Variable                  | Valeur par défaut                  | Utilité                                                                 |
| ------------------------- | ---------------------------------- | ----------------------------------------------------------------------- |
| `DATA_API_SECRET`         | Aucune, obligatoire en mode direct | Jeton Bearer de 64 caractères hexadécimaux                              |
| `DATA_API_BASE_URL`       | Aucune en mode direct              | URL interne Data ou HTTPS                                               |
| `API_BIND_HOST`           | 127.0.0.1 en direct                | Compose impose 0.0.0.0 dans le conteneur, publication locale uniquement |
| `API_BODY_LIMIT_BYTES`    | 32768                              | Taille maximale des corps JSON / formulaire                             |
| `RATE_LIMIT_WINDOW_MS`    | 60000                              | Fenêtre de limitation                                                   |
| `RATE_LIMIT_MAX_REQUESTS` | 120                                | Plafond d'API par instance ou par client si proxy vérifié               |
| `TRUST_PROXY_HOPS`        | 0                                  | Ne pas faire confiance au header d'IP du client                         |

En mode public, Helmet protège les en-têtes et configure CSP pour les ressources
locales, les images et les animations vidéo `blob:`. Le script inline et eval sont interdits ; la compilation dynamique de Zod
est désactivée côté navigateur (le contrat reste identique). Les styles inline
nécessaires à la composition restent autorisés.
Les sondes de vie et les ressources statiques ne consomment pas le quota API.
Les erreurs inattendues ne renvoient ni trace ni détail SQL.

Le quota par instance est conservateur et s'applique même sans connaître
la topologie réseau Render. Après vérification du nombre de proxies de
confiance sur **cet environnement**, `TRUST_PROXY_HOPS` peut définir cette
valeur : la limite par client s'ajoute alors au plafond global (trois fois le
quota). Ne pas prendre arbitrairement le premier en-tête
`X-Forwarded-For` comme identité. Les quotas sont locaux au processus :
si plusieurs instances sont déployées, utiliser un magasin partagé.

## Valeurs FastAPI

| Variable                           | Valeur par défaut   | Utilité                                    |
| ---------------------------------- | ------------------- | ------------------------------------------ |
| `DATA_API_SECRET`                  | Aucune, obligatoire | Même clé que NestJS                        |
| `DATA_API_BODY_LIMIT_BYTES`        | 32768               | Taille maximale du corps d'un POST         |
| `DATA_API_RATE_LIMIT_WINDOW_MS`    | 60000               | Fenêtre de limitation globale authentifiée |
| `DATA_API_RATE_LIMIT_MAX_REQUESTS` | 120                 | Plafond par processus                      |

FastAPI refuse de démarrer sans clé. Les trois routes métier requièrent une
authentification de service ; la sonde `/sante` ne la requiert pas. Le CORS
ouvert a été retiré : le navigateur parle à NestJS. Swagger reste un outil
de développement local, pas un accès public au moteur.

## Déployer et tester

Après validation de la PR, conserver dans Render `NODE_ENV=production`,
`APP_MODE=public-demo`, `DATABASE_URL` (lecteur TLS), et
`PARCOURS_CACHE_VERSION`. Les limites NestJS ont des valeurs par défaut ;
aucune nouvelle clé ne doit être ajoutée à Render pour le mode cache.
Ne pas modifier le cache pour déployer ces protections. Les paramètres et
les résultats de test ne doivent jamais contenir de secret.

Lancer `npm run lint`, `npm run format:check`, `npm run typecheck`,
`npm test`, `npm run build` puis les tests Python dans `data-brique/`.
Vérifier le parcours local avec la Data authentifiée, le mode public avec
une base de recette, la lecture de vidéos sous CSP ainsi que les réponses
401/413/429 et la disponibilité des sondes. Pour un service Data déjà lancé :

```bash
node --env-file=.env scripts/verifier-api-data.mjs http://127.0.0.1:8000
```

Ces protections ne remplacent ni le contrôle des accès au dépôt et aux comptes
Render/Neon, ni un audit continu des dépendances. La version publique est un
prototype volontairement anonyme, sans collecte de coordonnées en base.
