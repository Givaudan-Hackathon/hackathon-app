# Rétrospective IA — Tech Leads

**Hackathon HETIC × Givaudan 2026 — Équipe 15**

## 1. Utilisation de l'IA pendant le projet

Durant ce hackathon, nous avons utilisé l'intelligence artificielle comme assistant de développement, d'analyse technique, de rédaction documentaire et de génération de tests.

En tant que Tech Leads, notre objectif était d'accélérer la réalisation du prototype tout en garantissant la cohérence de l'architecture, la maintenabilité du code et la faisabilité du déploiement.

L'IA nous a notamment accompagnés dans l'intégration des différentes briques techniques, la résolution de bugs, la configuration de Docker Compose, l'intégration du cache IA et la sécurisation des API.

## 2. Exemples concrets et analyse critique

Les consignes suivantes sont reformulées à partir des tickets GitHub et ne constituent pas des citations exactes des prompts utilisés.

| Consigne donnée à l'IA                                                           | Contrôles et corrections                                                                                | Enseignement                                                      |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Poursuivre la qualification du besoin lorsqu'aucun arôme pertinent n'est trouvé. | Correction d'un faux positif associant « alimentaire » à « lime » et ajout d'un test de non-régression. | Anticiper les cas limites.                                        |
| Permettre la navigation entre les étapes sans perdre les informations.           | Vérification de l'invalidation du paiement fictif, des doubles clics et des refus.                      | Expliciter les règles métier.                                     |
| Connecter React, NestJS et Python sans réécrire le moteur Data.                  | Vérification du contrat HTTP, des données transmises et de la gestion des erreurs.                      | Respecter les responsabilités de chaque composant.                |
| Automatiser le démarrage avec Docker Compose.                                    | Vérification des quatre services et exécution de parcours sur la stack réelle.                          | Démontrer la faisabilité par l'exécution.                         |
| Exploiter les réponses précalculées en production.                               | Distinction entre catalogue de recette et catalogue complet, contrôle de la compatibilité des réponses. | Vérifier la provenance et la qualité des données.                 |
| Sécuriser les API avant le déploiement.                                          | Contrôle de l'authentification interservices, des secrets et de la limitation des requêtes.             | Une application fonctionnelle n'est pas nécessairement sécurisée. |

## 3. Encadrement de l'IA

Pour limiter les risques liés au code généré, nous avons structuré son utilisation autour de plusieurs mécanismes :

- Des fichiers `AGENTS.md` pour communiquer les conventions et contraintes du dépôt.
- Des ADR pour formaliser les décisions architecturales et leurs justifications.
- Des tickets GitHub avec des critères d'acceptation.
- Des tests automatisés pour détecter les régressions.
- Des pull requests et des revues de code.
- Une CI GitHub pour contrôler les modifications indépendamment des affirmations de l'IA.

Cette démarche permet de distinguer une solution proposée d'une solution effectivement vérifiée.

## 4. Bénéfices et limites

L'IA nous a permis d'accélérer le développement, d'explorer plusieurs solutions techniques et de faciliter la rédaction des tests et de la documentation.

Elle nous a également aidés à analyser les conséquences d'une modification sur plusieurs composants de l'application.

Cependant, nous avons constaté qu'une solution générée pouvait fonctionner sur un scénario nominal tout en présentant des défauts sur des cas limites. Une consigne insuffisamment précise pouvait également entraîner une mauvaise interprétation des règles métier.

La réussite des tests automatisés ne garantit pas à elle seule la qualité métier, l'accessibilité ou la sécurité de l'application.

L'IA peut donner une impression d'avancement qui ne correspond pas nécessairement à l'état réel du projet.

## 5. Ce que nous ferions différemment

Lors d'un prochain projet, nous chercherions à :

- Définir les critères d'acceptation avant chaque implémentation.
- Identifier davantage de cas limites avant la génération du code.
- Décomposer les demandes complexes en tâches plus petites.
- Exiger des preuves d'exécution plutôt que des affirmations de réussite.
- Intégrer plus tôt les contraintes de sécurité et d'interopérabilité.

## 6. Enseignement principal

**Définir des contraintes est nécessaire, mais démontrer la faisabilité est indispensable.**

Ce hackathon nous a permis de comprendre que notre rôle de Tech Leads ne consiste pas uniquement à définir une architecture ou à encadrer la génération de code par l'IA. Il consiste également à démontrer que les solutions proposées sont réalisables, intégrables et vérifiables dans les conditions réelles du projet.

L'IA a été un accélérateur, mais elle n'a pas remplacé notre responsabilité technique.

Les arbitrages, la validation des résultats et la compréhension du code restent des responsabilités humaines.

## 7. Références GitHub

- [Ticket #20 — Prototype React et corrections](https://github.com/Givaudan-Hackathon/hackathon-app/issues/20)
- [Ticket #21 — Docker Compose](https://github.com/Givaudan-Hackathon/hackathon-app/issues/21)
- [Ticket #31 — Relais NestJS vers Python](https://github.com/Givaudan-Hackathon/hackathon-app/issues/31)
- [Ticket #33 — Évolution du parcours client](https://github.com/Givaudan-Hackathon/hackathon-app/issues/33)
- [PR #48 — Intégration du cache V2.4](https://github.com/Givaudan-Hackathon/hackathon-app/pull/48)
- [PR #49 — Sécurisation des API](https://github.com/Givaudan-Hackathon/hackathon-app/pull/49)
