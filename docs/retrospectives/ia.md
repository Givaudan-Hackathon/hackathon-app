# Rétrospective sur l’IA

Équipe 15 · Tech Leads Christopher De Pasqual et Adav Mathiaparanam ·
9 novembre au 6 décembre 2026

## Le retour d’Adav sur la vérification du code assisté

Adav retient la nécessité de vérifier une solution dans l’environnement qui
servira à l’équipe. Le démarrage Compose en donne un exemple. La vérification
porte sur les quatre services, leur ordre de démarrage et le parcours lancé dans
le navigateur avec les API réelles. Pour un prochain projet, Adav propose de
préciser les cas limites avant l’implémentation et de demander le résultat des
tests avec chaque changement important.
[Démarrage Compose #21](https://github.com/Givaudan-Hackathon/hackathon-app/issues/21) ·
[Rétrospectives proposées par Adav](https://github.com/Givaudan-Hackathon/hackathon-app/pull/55)

## Ce que Christopher retient de l’usage du modèle

Dans l’atelier historique, Ollama aide à interpréter une description libre et
le moteur rapproche le besoin de produits du catalogue. Le benchmark Data
compare les méthodes de recherche. J’ai appris à lire les résultats avec le jeu
de cas et la version du moteur qui les ont produits. Les 26 réussites complètes
sur 30 cas de référence portaient sur une version corrigée. Les 6 réussites sur
10 cas nouveaux portaient sur une révision antérieure. Cet écart m’incite à
réserver des cas nouveaux pour mesurer ce que le système généralise réellement.
[Benchmark Data](../../data-brique/benchmark/resultats.md) ·
[Validation métier #29](https://github.com/Givaudan-Hackathon/hackathon-app/issues/29)

En production, j’ai travaillé avec Data sur un autre aspect du problème. NestJS
lit des recommandations préparées en amont et rend leur provenance explicite.
Avec le cache, l’enjeu est de savoir si les choix du client correspondent
réellement à la demande qui a produit le résultat. Le 6 décembre, le pilote
yaourt, mangue et fruit de la passion a rendu trois pistes dans un résultat exact.
Une variante libre hors couverture a rendu zéro piste et un statut `absent`.
Ces deux cas valident le comportement public pour les demandes essayées.
[Contrat du parcours](../../openapi.yaml) ·
[Cache et résultats de recette](../CACHE-PARCOURS.md)

## Trois exemples de Christopher sur l’IA pour coder

Les consignes ci-dessous sont reformulées à partir des travaux documentés.

- **Poursuivre la qualification quand le projet est trop vague.** Dans la
  simulation du 13 novembre, « produit alimentaire » contenait la suite de
  lettres `lime` et déclenchait une interprétation citron vert. J’ai fait
  ajouter un test qui échouait avant la correction. J’ai ensuite vérifié que
  l’atelier posait d’abord une question sur le produit, puis sur le goût. Je
  donne désormais un exemple où la règle doit s’appliquer et un cas voisin
  qui doit rester sans correspondance.
  [Ticket #20](https://github.com/Givaudan-Hackathon/hackathon-app/issues/20) ·
  [PR #28](https://github.com/Givaudan-Hackathon/hackathon-app/pull/28)
- **Permettre de revenir dans le parcours en conservant la saisie.** Le
  prototype précédent comportait un paiement fictif associé au brief. J’ai
  fait expliciter ce qui devait être conservé et ce qui devait être invalidé
  lorsqu’un client corrigeait son projet. Les essais ont couvert le retour en
  arrière, le refus simulé et la reprise, le double clic et l’invalidation du
  paiement après modification du brief. Cette règle appartient au produit.
  Je la mets dans le ticket avant de faire implémenter la navigation.
  [Ajustements et résultats du ticket #20](https://github.com/Givaudan-Hackathon/hackathon-app/issues/20)
- **Raccorder les recommandations précalculées au parcours public.** En
  vérifiant la PR #48, j’ai séparé les jeux de recette de ceux de production.
  L’index du catalogue complet manquait sur le poste de recette et les huit
  réponses complémentaires avaient été calculées sur l’échantillon. L’importeur
  refuse le chargement distant de ce jeu marqué `recette_uniquement`. J’ai
  gardé la compatibilité avec V2.3 et soumis l’activation de V2.4 à la génération
  du complément sur le catalogue complet. Une comparaison local/cache doit
  toujours relever la version du jeu et la provenance des données.
  [PR #48](https://github.com/Givaudan-Hackathon/hackathon-app/pull/48) ·
  [Procédure de cache](../CACHE-PARCOURS.md)

## Ce que je conserverais dans un prochain projet

L’IA m’a aidé à explorer des options, à préparer des tests et à suivre une
modification de React jusqu’au contrat Python. J’ai appris à demander des
preuves d’exécution adaptées à la question. Un test de contrat vérifie les
échanges entre services. Un essai navigateur vérifie le parcours visible. Un
jeu de briefs relus par Data et Product permet de juger les recommandations.
Sur la PR de sécurisation, les contrôles incluaient la vérification des accès
serveur à serveur, des limites de requêtes et de la continuité du parcours.
[PR #49](https://github.com/Givaudan-Hackathon/hackathon-app/pull/49)

Je garderais l’assistant pour explorer, implémenter et tester des tâches
délimitées. Je définirais d’abord les règles métier et les cas limites. Les
fichiers `AGENTS.md` donnent les contraintes du dépôt, les ADR documentent
les décisions et la CI exécute les contrôles de la PR. À la revue, je veux
que l’auteur explique la règle modifiée et montre le résultat du test. Pour
les essais avec un assistant, je fournis des données synthétiques et une
configuration expurgée des identifiants. Le choix d’accepter un changement
et les arbitrages avec Data et Product restent de ma responsabilité.
[Consignes du dépôt](../../AGENTS.md) · [Journal des ADR](../adr/README.md)
