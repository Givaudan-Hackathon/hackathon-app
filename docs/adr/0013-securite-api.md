# ADR 0013 — Authentifier la frontière NestJS–Data et borner l'API publique

- Date : 3 décembre 2026
- Statut : Proposée ; réalisation à relire par Tech et Data
- Décideurs : Tech leads et Data

## Contexte

Le prototype a deux modes distincts : le calcul Data en développement et
les réponses PostgreSQL précalculées en production publique. NestJS reçoit
les requêtes du navigateur ; aucun identifiant partagé ne peut être confié
à React. Jusqu'ici le réseau local et l'absence de l'IA en production
limitaient l'exposition, mais ne constituaient pas une authentification
entre applications. Les ressources de la démonstration sont limitées.

## Options

1. Isoler Python par le réseau uniquement : simple, mais aucune preuve
   d'identité pour un relais distant.
2. Réseau privé et secret Bearer aléatoire partagé uniquement entre
   serveurs : faible coût, révocable, vérifiable par FastAPI ; nécessite
   un échange de configuration et TLS hors réseau local.
3. Identités de services avec mTLS ou OAuth : rotation et attribution plus
   avancées, disproportionnées pour les deux services du prototype actuel.

## Décision proposée

Retenir l'option 2 et conserver les modes de l'ADR 0011 et de l'ADR 0012.
Le mode direct exige `DATA_API_SECRET` dans NestJS et Python. Les routes
Data métier vérifient la clé ; les sondes de disponibilité restent sans
authentification. Les services locaux ne publient leurs ports qu'en boucle
locale. Ne pas créer de clé dans le client React.

Le mode public n'utilise pas Python ni le secret Data. Il exige sa
configuration de cache et réutilise PostgreSQL en lecture seule avec TLS.
Les protections HTTP comprennent la validation de configuration,
les limites de taille et de fréquence, les en-têtes Helmet et une CSP
compatible avec les animations locales. Un quota global fonctionne sans
faire confiance à un en-tête d'identité client non vérifié.

## Conséquences

Les consommateurs HTTP de Data (NestJS, scripts de vérification et outils
Streamlit) doivent transmettre le même secret. Les versions des deux
services sont à mettre à jour ensemble. Aucun changement de modèle IA ni
de schéma du cache n'est nécessaire. En production cache, aucune nouvelle
variable obligatoire dans Render.

Si Data devient accessible sur Internet, les Tech leads et la Data devront
contrôler TLS, le réseau, la rotation de la clé et les quotas. Le quota
en mémoire ne couvre pas une architecture multi-instance. La protection
ne remplace pas une authentification utilisateur si le produit quitte
le périmètre public de démonstration.

Voir la [procédure de configuration et de vérification](../SECURITE-API.md).
