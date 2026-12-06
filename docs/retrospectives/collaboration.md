# Rétrospective collaboration — Tech Leads

**Hackathon HETIC × Givaudan 2026 — Équipe 15**

## 1. Organisation de l'équipe

Notre rôle en tant que Tech Leads a été de structurer le développement du prototype, de définir les contraintes techniques et de faciliter la collaboration entre les différentes compétences de l'équipe.

Nous avons organisé le travail autour de trois enjeux principaux :

- La cohérence de l'architecture technique.
- La coordination entre les besoins Product, Tech et Data.
- La livraison d'un prototype fonctionnel et accessible publiquement.

Notre objectif n'était pas de centraliser toutes les décisions, mais de fournir un cadre permettant à chacun de contribuer au projet.

## 2. Méthodes et outils de collaboration

Nous avons utilisé GitHub comme point central de coordination technique.

| Outil          | Objectif                                          |
| -------------- | ------------------------------------------------- |
| Issues         | Définir les tâches et les critères d'acceptation. |
| Branches Git   | Isoler les développements.                        |
| Pull requests  | Contrôler et intégrer les contributions.          |
| ADR            | Documenter et justifier les décisions techniques. |
| CI GitHub      | Détecter les erreurs et les régressions.          |
| Documentation  | Partager les procédures et les connaissances.     |
| Docker Compose | Standardiser l'environnement de développement.    |

Ces mécanismes ont permis de rendre les contributions traçables et de limiter la dépendance aux connaissances individuelles.

## 3. Exemples concrets de collaboration

### Définition d'un environnement commun

La mise en place d'un environnement de développement commun avec Docker Compose a constitué une étape importante.

L'objectif était de permettre aux membres de l'équipe de travailler sur une architecture composée de plusieurs services sans multiplier les configurations individuelles.

L'enjeu ne se limitait pas à définir une stack technique : il fallait démontrer que ses composants pouvaient fonctionner ensemble.

### Coordination entre Tech et Data

L'intégration du moteur Python/FastAPI avec React et NestJS a nécessité de définir les responsabilités de chaque composant.

Nous avons privilégié une séparation claire :

- React pour l'expérience utilisateur.
- NestJS pour la validation des demandes et l'orchestration.
- Python pour la logique de recommandation Data.
- PostgreSQL pour la conservation des réponses précalculées.

Cette séparation a permis de préserver le travail de la Data tout en développant l'application web.

Le contrat d'échange entre les composants a constitué un élément essentiel de cette collaboration.

### Adaptation aux évolutions du produit

Le passage d'une approche conversationnelle à un parcours structuré a nécessité une adaptation de l'architecture et des modalités d'intégration.

Nous avons dû concilier les besoins du produit, les capacités du moteur Data et les contraintes de déploiement.

Cette évolution montre l'importance de ne pas considérer une décision technique comme définitive lorsque les besoins du projet évoluent.

### Préparation du déploiement public

Le déploiement a nécessité de prendre en compte plusieurs contraintes :

- Un budget cible de 0 €.
- Une application accessible indépendamment des ordinateurs de l'équipe.
- L'absence d'inférence IA dynamique en production.
- La disponibilité des recommandations précalculées.
- La sécurité des connexions et des secrets.

Le choix de Render, Neon et d'un cache PostgreSQL versionné représente un compromis entre les ambitions du produit et les ressources disponibles.

## 4. Ce qui a bien fonctionné

- La formalisation des décisions techniques dans les ADR.
- La séparation des responsabilités entre les composants.
- La centralisation du travail dans GitHub.
- L'automatisation des contrôles avec la CI.
- L'adaptation de l'architecture aux contraintes du hackathon.
- La livraison d'une démonstration publique fonctionnelle.

La documentation a également permis de conserver les raisons des décisions, au-delà de leur seule implémentation.

## 5. Difficultés et limites

Notre organisation présentait néanmoins plusieurs limites.

| Difficulté                                         | Enseignement                                            |
| -------------------------------------------------- | ------------------------------------------------------- |
| Dépendances entre les développements Tech et Data. | Définir les contrats d'échange plus tôt.                |
| Évolution du parcours utilisateur.                 | Prévoir une architecture adaptable.                     |
| Intégration de plusieurs technologies.             | Valider rapidement une tranche verticale complète.      |
| Documentation à actualiser après les évolutions.   | Intégrer la documentation aux critères de finalisation. |
| Contraintes de temps et de déploiement.            | Prioriser les fonctionnalités démontrables.             |

L'existence d'issues, d'ADR et de pull requests ne garantit pas, à elle seule, une collaboration efficace. Ces outils doivent être accompagnés d'échanges réguliers et de validations concrètes.

## 6. Ce que nous ferions différemment

Pour un prochain projet, nous chercherions à :

- Définir les interfaces entre les équipes dès le début.
- Identifier plus tôt les dépendances bloquantes.
- Mettre en place rapidement une tranche verticale fonctionnelle.
- Déployer une première version publique plus tôt.
- Intégrer systématiquement la documentation aux critères d'acceptation.
- Prévoir davantage de temps pour les revues et les tests d'intégration.
- Distinguer clairement une décision proposée, acceptée, implémentée et vérifiée.

## 7. Enseignement principal

**Définir des contraintes est nécessaire, mais démontrer collectivement la faisabilité est indispensable.**

Notre rôle de Tech Leads ne consiste pas uniquement à choisir des technologies, à répartir les tâches ou à imposer des conventions.

Il consiste également à créer les conditions permettant aux différentes compétences de l'équipe de travailler ensemble et de produire une solution cohérente, réalisable et vérifiable.

La réussite technique d'un projet dépend autant de la qualité de sa collaboration que de la qualité de son code.

## 8. Références

- [Ticket #20 — Prototype React](https://github.com/Givaudan-Hackathon/hackathon-app/issues/20)
- [Ticket #21 — Docker Compose](https://github.com/Givaudan-Hackathon/hackathon-app/issues/21)
- [Ticket #31 — Intégration NestJS et Python](https://github.com/Givaudan-Hackathon/hackathon-app/issues/31)
- [Ticket #37 — Déploiement public](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37)
- [Journal des décisions architecturales](../adr/README.md)
- [ADR 0011 — Déploiement](../adr/0011-deploiement.md)
- [ADR 0012 — Cache IA](../adr/0012-cache-conversationnel.md)
