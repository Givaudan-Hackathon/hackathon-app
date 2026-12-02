# ADR 0012 — Stocker les réponses de démonstration dans PostgreSQL

- Date : 2026-12-01
- Statut : stockage en base retenu pour la démo, modalités d’échange proposées à la revue Tech et Data
- Suivi : [ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37)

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

## Décision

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

### Raccordement du parcours structuré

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
