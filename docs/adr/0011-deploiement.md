# ADR 0011 — Déployer la démonstration publique sur Render et Neon

- Date : 2026-12-01
- Statut : choix d’architecture accepté le 30 novembre. Relecture de l’ADR par Tech et Data à consigner.
- Décideur : Christopher, d’après le [ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37)

- Actualisation M3 : 2026-12-06

## Déploiement public

URL : https://hackathon-app-tftf.onrender.com/

L'architecture de livraison repose sur Render pour l'application
React/NestJS et Neon pour PostgreSQL. Le parcours public utilise
POST /api/parcours et les recommandations précalculées.

## Contexte

La démo d’arômes doit être accessible en HTTPS le 3 décembre et jusqu’au
31 décembre 2026, avec un budget d’hébergement de 0 € et les postes de l’équipe
éteints. Le dépôt fournit déjà le build React/Vite, l’API NestJS et un
environnement Compose avec Python et PostgreSQL. Les secrets sont fournis côté
serveur au démarrage. [Consignes de déploiement du hackathon](https://learn.glassworks.tech/fullstack-setup/hackathon-semaine-2/deployer)

L’[ADR 0002](0002-fournisseur-ia.md) concerne l’appel à Ollama pour l’atelier.
L’[ADR 0009](0009-api-nestjs.md) fixe le rôle de NestJS et décrit le relais HTTP
vers Python. Le développement connecté continue d’utiliser ce relais. Pour la
démo publique, Data exécute Python et le modèle en amont et NestJS lira les
réponses précalculées dans PostgreSQL. L’[ADR 0012](0012-cache-conversationnel.md)
décrit le cache et son import.

## Critères

Le ticket du 30 novembre fixe le budget, la disponibilité et l’autonomie de la
démo et consigne le choix Render + Neon. La première trace datée retrouvée de
la matrice pondérée est cet ADR du 1er décembre.
[Ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37)

Une option doit offrir une URL publique HTTPS, un runtime applicatif
conteneurisé, un PostgreSQL persistant et une démo autonome jusqu’au
31 décembre. Elle doit permettre un coût de 0 € sans essai qui bascule vers du
payant. Le respect du budget dépend des quotas du compte et de la recette.

La grille évalue l’intégration du parcours à 40 %, le déploiement et le retour
arrière à 35 % et la disponibilité de l’interface à froid à 25 %. Les poids
donnent la priorité à la cohérence du parcours et à la charge de mise en place
pour ce jalon. Les notes vont de 1 à 5. Elles s’appuient sur les offres publiques
et les caractéristiques des architectures. Les délais et la capacité feront
l’objet de mesures à la recette.

## Options

Offres vérifiées le 1er décembre 2026.

- **A · Render Web Service Free en Docker et Neon Free.** NestJS sert le
  build React, ses ressources statiques et les routes `/api`. Un service Render
  et un projet Neon constituent les deux ressources hébergées.
  [Docker sur Render](https://render.com/docs/docker)
- **B · Render Static Site, Render Web Service Free en Docker et Neon Free.**
  Le site statique distribue le build React via CDN. Un service Docker allégé
  sert uniquement l’API NestJS sur une deuxième origine et applique une règle
  CORS pour l’origine du front. Trois ressources sont à configurer et les
  deux déploiements applicatifs doivent servir des versions compatibles.
  [Sites statiques Render](https://render.com/docs/static-sites)

| Critère                              |     Poids | A · React et Nest sur un service Render                    | B · React statique et API Docker séparés sur Render            |
| ------------------------------------ | --------: | ---------------------------------------------------------- | -------------------------------------------------------------- |
| Intégration du parcours              |      40 % | 5 · origine unique et appels relatifs `/api`               | 3 · deux origines, URL d’API et CORS à configurer              |
| Déploiement et rollback              |      35 % | 5 · un build applicatif et un SHA pour les deux composants | 3 · deux déploiements à synchroniser et deux versions à suivre |
| Disponibilité de l’interface à froid |      25 % | 2 · la page et l’API attendent le réveil du service        | 5 · le CDN sert la page pendant le réveil de l’API             |
| **Total pondéré sur 5**              | **100 %** | **4,25**                                                   | **3,50**                                                       |

Les deux options utilisent un seul service de calcul Render Free. Le formulaire
Render affiche 0,1 CPU et 512 Mo de mémoire. Render accorde 750 heures d’instance gratuites par mois civil au workspace, partagées
entre ses services. Après 15 minutes sans trafic, le service est mis en veille.
Render annonce environ une minute de réveil. Le trafic sortant et les minutes de
build ont des quotas séparés. En décembre, un service actif en continu
consommerait 744 heures et laisserait 6 heures sur ce quota partagé.
[Offre gratuite Render](https://render.com/docs/free)

Neon Free est une offre permanente. Elle publie par projet 100 CU-heures de
calcul et 5 Go de transfert par mois ainsi que 1 Go de stockage. Le calcul se
met en veille après 5 minutes d’inactivité. À 0,25 CU, 100 CU-heures représentent
400 heures de calcul actif. La durée d’accès dépend donc de l’activité et de
la configuration du calcul. Render Postgres Free expire après 30 jours, ce qui
réduit la marge de préparation et de maintien de la démo.
[Tarifs Neon](https://neon.com/pricing) · [Offre gratuite Render](https://render.com/docs/free)

## Décision

Retenir **A**. L’origine unique simplifie le parcours de démo et le déploiement
commun maintient la compatibilité entre le front et l’API. Le runtime de
production utilise `Dockerfile.production`, une image multiétape Node 24 sur
Debian trixie et un utilisateur non privilégié. NestJS sert le build React,
ses ressources statiques et les appels relatifs `/api`. Le routage de
l’interface préserve les erreurs de l’API et les ressources manquantes.

Le service Render est prévu à Frankfurt. Le projet Neon `givaudan-hackathon`
a été créé dans cette région avec PostgreSQL 17 et la branche `production`
sans date d’expiration affichée dans la console au 1er décembre. Le cache sera
lu depuis cette base via TLS avec vérification des certificats.
[Connexion sécurisée à Neon](https://neon.com/docs/connect/connect-securely)

## Stratégie de déploiement

### Déclenchement

Intégrer le socle dans `develop` via PR. Promouvoir la version relue dans
`main` via une autre PR. Render construit `./Dockerfile.production` depuis la
racine de `main`, après réussite de la CI via **After CI Checks Pass**.
Relever le SHA indiqué **Live** par Render et le consigner dans le
[ticket M3](https://github.com/Givaudan-Hackathon/hackathon-app/issues/53).
[Déploiement après CI sur Render](https://render.com/docs/deploys)

### Secrets

Renseigner `DATABASE_URL` dans les variables du service Render. Les Tech leads
habilités à administrer le service gèrent cet accès. Le navigateur appelle
NestJS et l’API utilise la chaîne de connexion côté serveur. Les identifiants
du rôle SQL qui applique les migrations et importe le cache sont conservés
séparément des identifiants de lecture de l’application. Avant la promotion,
contrôler l’historique de l’image, l’absence de fichiers `.env` dans l’image et
l’absence de secrets dans le bundle React.
[Variables d’environnement et secrets sur Render](https://render.com/docs/configure-environment-variables)

### Base

La première mise en ligne technique vérifie la connexion SQL avec
`GET /api/health`. Les scripts `db/init/` initialisent le PostgreSQL local de
Compose, où les routes de diagnostic utilisent la table `questions`. En
production, ces routes sont désactivées.

Pour la recette conversationnelle, Tech et Data valident le schéma versionné
du cache sur le premier export. Tech teste la migration sur une base d’essai,
puis applique une fois le fichier SQL prévu sur la base Neon existante depuis
le dev container, avec `psql -v ON_ERROR_STOP=1`, une connexion directe TLS et
le rôle de migration. Tech importe ensuite le jeu de réponses synthétiques
validé, puis active sa version côté NestJS. Le déploiement applicatif et le
démarrage du conteneur sont indépendants de ces opérations SQL.
[ADR de migration et d’import du cache](0012-cache-conversationnel.md)

### IA et limites

Data génère les recommandations en amont. En mode public, `POST /api/parcours`
consulte le cache PostgreSQL et renvoie la provenance affichée par le front.
Une demande hors cache permet de modifier le projet ou de simuler une demande
de contact expert. La [recette publique du 6 décembre](../CACHE-PARCOURS.md#vérification-publique-du-6-décembre-2026)
consigne le résultat du pilote et celui d’une demande hors couverture.
[ADR du cache conversationnel](0012-cache-conversationnel.md)

### Vérification et jalon

- Configurer la sonde Render sur `/api/health/live`, qui répond sans requête SQL.
  Contrôler ponctuellement `/api/health` pour vérifier la connexion à Neon.
  [Sondes Render](https://render.com/docs/health-checks)
- Vérifier l’URL HTTPS, les assets, les erreurs API, la base et la version du
  cache après redémarrage. Tester la saisie hors cache, mesurer le réveil après
  une heure sans visite et relever la mémoire et le comportement de trois
  parcours simultanés. Vérifier les journaux.
- Faire valider par Product le parcours avec indicateur de cache, en
  navigation privée sur un téléphone en réseau mobile, avec les postes de
  l’équipe arrêtés.
- Consigner les quotas et leur suivi hebdomadaire, le titulaire des comptes,
  la personne responsable du déploiement et les résultats de recette dans le
  ticket. Vérifier la disponibilité de l’URL chaque semaine jusqu’au
  31 décembre.
- Inscrire l’URL publique dans la feuille des groupes et en tête du README.
  Une fois la recette validée, placer `m3` sur le SHA de `main` effectivement
  déployé avant le 6 décembre à 23 h 50. Désactiver ensuite le déploiement
  automatique pour geler cette version jusqu’au 31 décembre.
  [Barème du jalon](https://learn.glassworks.tech/fullstack-setup/hackathon-semaine-2/evaluation)

### Retour arrière

Depuis la console Render, restaurer le déploiement applicatif précédent.
Vérifier le SHA, la compatibilité du schéma et la version du cache, puis
rejouer la sonde, la connexion SQL et le parcours. La restauration de la base
relève d’une procédure SQL distincte, à tester avant une migration incompatible.
Consigner le résultat dans le ticket.
[Rollback Render](https://render.com/docs/rollbacks)

## Conséquences

- Une origine HTTPS et une version commune du front et de l’API simplifient
  la recette et le rollback.
- La page et l’API partagent le réveil de Render. Neon peut aussi se réveiller
  au premier accès SQL. Une modification du front reconstruit l’image commune.
- Le parcours public est limité aux recommandations couvertes par le cache.
  Le parcours structuré ne dépend pas d’une session conversationnelle côté serveur.

### À revoir si

Revoir l’architecture si le réveil mesuré dépasse 120 secondes, si la mémoire
ou les délais empêchent trois parcours simultanés, si les quotas compromettent
la démo à 0 € jusqu’au 31 décembre ou si Product demande un parcours libre
au-delà du cache.

Le SHA déployé, les mesures, l’URL et le résultat du rollback sont suivis dans
le [ticket #37](https://github.com/Givaudan-Hackathon/hackathon-app/issues/37).

## Actualisation M3

Le parcours structuré remplace le contrat conversationnel initialement
envisagé pour la démonstration publique.

Le choix Render + Neon et l'image Docker unique restent inchangés.
Le moteur Python est utilisé en développement et pour la génération
préalable des recommandations, sans inférence dynamique en production.

Le budget cible reste de 0 €, sous réserve des quotas des offres gratuites.

Les mesures de recette, le SHA effectivement déployé et la confirmation
des quotas doivent être consignés avant la publication du tag m3.

Voir l'[ADR 0012](0012-cache-conversationnel.md) pour le fonctionnement
du cache et l'[issue #53](https://github.com/Givaudan-Hackathon/hackathon-app/issues/53)
pour le suivi de la livraison finale.
