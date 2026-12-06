# ADR 0012 — Stocker les réponses de démonstration dans PostgreSQL

- Date : 2026-12-01
- Statut : stockage en base retenu pour la démo, modalités d’échange proposées à la revue Tech et Data
- Suivi : [ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37)

- Actualisation M3 : 2026-12-06

## Contexte

La démo publique doit rejouer de vrais résultats du moteur Data à partir de
parcours préparés avec Product. Le modèle s’exécute en amont. Une fois le
cache livré, NestJS traitera `POST /api/conversation` avec les objets
conversationnels préremplis. Le front affichera la provenance renvoyée par
l’API.
[Contrat HTTP actuel](../../openapi.yaml)

## Options

1. **Fichier JSON embarqué dans l’image.** Lecture locale immédiate, validation
   possible au build et version liée au SHA. Toute nouvelle génération oblige
   à reconstruire et redéployer l’image.
2. **Jeu de données versionné dans PostgreSQL.** Import dans la base Neon
   prévue par l’[ADR 0011](0011-deploiement.md). Les données restent disponibles
   après un redémarrage et plusieurs versions peuvent coexister pendant un
   déploiement ou un rollback. La lecture dépend d’une connexion à PostgreSQL.

## Décision initiale — approche conversationnelle

Stocker dans PostgreSQL les parcours de démo et les réponses précalculées,
avec un identifiant de version pour chaque jeu de données. Le cache sert un
contenu commun à partir de scénarios synthétiques. L’état des conversations
des visiteurs est propre à chaque session et reste en mémoire pour cette démo.
Un redémarrage efface les sessions en mémoire. Le parcours propose alors
de recommencer.

Proposition de contrat à valider sur un parcours complet fourni par Data
avant de figer le schéma et l’importeur.

- **Génération.** Product choisit les entrées, boutons et branches couverts
  jusqu’au brouillon d’échantillons. Le guide préconise 10 à 30 entrées.
  Data livre l’export JSON versionné du parcours et son script de génération.
  L’export trace la version du modèle, du prompt et du contrat, la date de
  génération et la provenance. Product relit les sorties dans la PR du cache
  avant la démo. Un changement de modèle ou de prompt produit un nouveau jeu
  de réponses.
  [Guide de déploiement du hackathon](https://learn.glassworks.tech/fullstack-setup/hackathon-semaine-2/deployer)
- **Lecture.** Chaque transition associe la version du jeu, le contexte avant
  l’appel et l’entrée au contexte suivant et à la réponse complète. Le
  contexte distingue les branches qui partagent une même étape. Data et Tech
  conviennent des règles de normalisation et des variantes couvertes. Un clic
  sur une piste utilise le `piste_id` de la réponse précédente de cette
  session. NestJS attribue un `session_id` propre à chaque conversation et
  remplace l’identifiant capturé lors de la génération.
- **Intégration.** Tech adapte le lecteur NestJS et son import PostgreSQL.
  Le mode serveur détermine si NestJS lit le cache en production ou relaie la
  requête vers Python en développement. Une saisie hors cache conserve le
  contexte et propose un parcours couvert. L’API renseigne la provenance
  (`cache` en production et `direct` pour une réponse Python) et le front
  l’affiche. OpenAPI, le contrat partagé et les consommateurs sont mis à jour
  ensemble lors de l’implémentation.
- **Livraison.** Prévoir une migration versionnée applicable à une base déjà
  initialisée, avec une commande d’import contrôlée. L’import valide le contrat,
  les réponses, l’unicité des entrées dans leur contexte et les transitions
  avant d’enregistrer le jeu de façon atomique. Réimporter la même version
  avec le même contenu est sans effet. L’import refuse un contenu différent
  sous une version déjà publiée. La nouvelle version est importée avant son
  activation et la version précédente reste disponible pour le rollback. Le
  compte SQL de l’application lit le cache. Les droits de migration et d’import
  sont réservés à l’opération de livraison.

## Conséquences et vérification

L’équipe Tech et la Data revoient ensemble le schéma et la procédure de mise à
jour. Les scripts de `db/init/` s’appliquent à l’initialisation locale. En
production, l’installation du schéma et l’import sont des opérations explicites
distinctes du démarrage du serveur. L’application sélectionne explicitement
la version du jeu compatible avec son contrat.

La recette vérifie un parcours complet, la même phrase dans deux contextes,
une entrée hors cache, deux visiteurs qui choisissent des pistes différentes,
la persistance du cache après redémarrage et le retour à la version précédente.
Le serveur doit distinguer une transition absente d’une indisponibilité SQL.

## Raccordement du parcours structuré — M3

La PR Data #43 livre un export stateless pour `POST /api/parcours`, distinct
de l’ancien contrat conversationnel avec session. Le premier raccordement
conserve les décisions de versionnement, d’import atomique, de lecture seule
et de provenance. Le format réel et sa procédure de migration sont décrits
dans [CACHE-PARCOURS.md](../CACHE-PARCOURS.md). La couverture N0/N1/N2 ne
permet pas de garantir toutes les associations. Une approximation doit être
identifiée explicitement ; des contraintes libres non couvertes donnent
une réponse hors cache, pas un résultat inventé. Le parcours conversationnel
historique n’est pas raccordé dans cette version.

Le script, le format définitif et les résultats de recette sont suivis dans le
[ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37).

### Architecture effectivement implémentée

Le parcours public utilise `POST /api/parcours`, sans session
conversationnelle côté serveur.

Deux modes sont disponibles :

- Développement : NestJS transmet la demande au moteur Python/FastAPI.
- Production : NestJS consulte exclusivement le cache PostgreSQL.

Le service `parcours.service.ts` valide les entrées avec Zod
et sélectionne le mode d'exécution.

Le service `parcours-cache.service.ts` normalise les paramètres,
construit les clés candidates, vérifie leur compatibilité et
retourne les recommandations précalculées.

### Structure du cache

La migration `db/migrations/001-parcours-cache.sql` crée deux tables :

| Table                   | Responsabilité                                      |
| ----------------------- | --------------------------------------------------- |
| parcours_cache_versions | Version, manifeste, empreinte SHA-256 et dates      |
| parcours_cache_entries  | Clé, demande, réponse, niveau et référence de copie |

La clé primaire composite associe la version du jeu et la clé du cache.

La clé métier suit le format :

```text
produit|fruit1|fruit2|sucre
```

Exemple : `yaourt|mangue|coco|peu`.

Le caractère `-` représente une valeur absente.

### Stratégie de recherche

Le lecteur recherche les clés candidates dans la version configurée
par `PARCOURS_CACHE_VERSION`.

La compatibilité est ensuite vérifiée sur la demande complète,
notamment le produit, les fruits, les goûts libres, la description,
la nuance, la texture et le sucre.

Les règles de repli sont les suivantes :

- Le produit ne peut pas être remplacé.
- Le premier fruit doit être conservé.
- Le second fruit peut être omis avec un avertissement.
- Une nuance ou une texture absente peut être signalée comme ignorée.
- Une précision contradictoire rend la réponse incompatible.
- Les goûts libres et la description doivent correspondre.
- Les contraintes de sucre « peu » et « sans » sont conservées.
- Le sucre « classique » peut correspondre à une absence de contrainte.

### Résultats et erreurs

| Situation                               | Comportement                                |
| --------------------------------------- | ------------------------------------------- |
| Correspondance exacte                   | Statut exact                                |
| Correspondance compatible avec omission | Statut partiel et champs ignorés            |
| Aucune correspondance                   | Statut absent, sans recommandation inventée |
| Requête invalide                        | HTTP 422                                    |
| Données précalculées invalides          | HTTP 502                                    |
| Base indisponible ou version inconnue   | HTTP 503                                    |

La provenance cache ou direct est déterminée par NestJS.

Une absence de correspondance ne déclenche aucun calcul IA
en production.

### Couverture des données

L'export V2.4 livré par Data dans la PR #45 contient :

| Niveau | Entrées |
| ------ | ------: |
| N0     |       2 |
| N1     |     486 |
| N2     |    1458 |
| Total  |    1946 |

Le complément du parcours pilote prévoit huit réponses
supplémentaires, portant le jeu complété à 1954 entrées.

La couverture n'est pas exhaustive. Les niveaux N3 et N4
ne sont pas intégralement générés.

### Versionnement et exploitation

L'import est transactionnel et idempotent pour un contenu identique.
Une modification du contenu impose un nouvel identifiant de version.

Le rôle applicatif dispose uniquement des droits de lecture du cache.
Les opérations de migration et d'import sont séparées du démarrage
de l'application.

Le rollback peut restaurer une version antérieure compatible
sans régénérer les recommandations.

Les réponses publiques vérifiées le 6 décembre identifient le jeu actif
`parcours-2026-12-03-v2.4.0-pilote-v1`. La recette a couvert le pilote exact
et une demande hors couverture. [Résultats de recette](../CACHE-PARCOURS.md#vérification-publique-du-6-décembre-2026)

### Conséquences pour M3

Cette architecture permet de présenter une démonstration autonome
sans exécuter de modèle IA sur l'hébergement public.

En contrepartie, la couverture dépend des données générées en amont
et chaque enrichissement nécessite une nouvelle livraison du cache.

La procédure opérationnelle reste documentée dans
[CACHE-PARCOURS.md](../CACHE-PARCOURS.md).
