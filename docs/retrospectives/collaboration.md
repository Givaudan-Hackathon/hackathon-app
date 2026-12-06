# Rétrospective de collaboration

Équipe 15 · Tech Leads Christopher De Pasqual et Adav Mathiaparanam ·
9 novembre au 6 décembre 2026

## Le travail des deux Tech Leads

Adav et Christopher ont travaillé ensemble du démarrage à la livraison. Le
9 novembre, Adav a fusionné les PR de Christopher sur l’environnement commun
et la CI. Le 12 novembre, Adav a livré la migration du backend vers NestJS et
Christopher a fusionné sa PR. Le 1er décembre, Adav a fusionné la promotion
préparée par Christopher pour la première mise en ligne. Ces échanges de rôle
ont permis de vérifier les changements ensemble à chaque étape.
[Environnement #2](https://github.com/Givaudan-Hackathon/hackathon-app/pull/2) ·
[CI #3](https://github.com/Givaudan-Hackathon/hackathon-app/pull/3) ·
[Migration NestJS #27](https://github.com/Givaudan-Hackathon/hackathon-app/pull/27) ·
[Première promotion #42](https://github.com/Givaudan-Hackathon/hackathon-app/pull/42)

Dans son bilan, Adav propose de définir les interfaces entre les équipes et de
faire tourner plus tôt une première tranche de bout en bout. Sur ce projet,
cela aurait permis de vérifier dès le cadrage qu’un choix saisi dans React
arrive jusqu’au moteur Data et revient sous une forme exploitable par le client.
[Rétrospectives proposées par Adav](https://github.com/Givaudan-Hackathon/hackathon-app/pull/55)

## Retour de Christopher sur le travail avec Product et Data

J’échangeais directement avec les Product sur les écrans et le parcours. Pour
chaque changement, je leur disais ce que nous pouvions livrer, puis je traduisais
les besoins qui concernaient Data en issues avec des critères d’acceptation.
Data proposait ses changements en pull request. Je relisais la réponse de l’API
et le comportement de l’interface à partir de ces critères. Une fois la version
intégrée à `develop`, nous la promouvions sur `main` au moyen d’une PR de
livraison. [Relais Nest–Python #31](https://github.com/Givaudan-Hackathon/hackathon-app/issues/31) ·
[PR d’intégration #28](https://github.com/Givaudan-Hackathon/hackathon-app/pull/28)

Le 13 novembre, j’ai choisi de brancher le contrat Python existant pour que
l’équipe puisse essayer une première tranche complète. Les questions
supplémentaires de l’étape Affiner ont gardé leur propre suivi. L’équipe pouvait
ainsi tester le parcours de bout en bout et traiter séparément les résultats
métier qui demandaient encore une validation.
[Évolution de l’affinage #30](https://github.com/Givaudan-Hackathon/hackathon-app/issues/30) ·
[Validation métier #29](https://github.com/Givaudan-Hackathon/hackathon-app/issues/29)

## Un arbitrage avec Product sur l’animation d’accueil

Product voulait conserver une animation au défilement à partir de ressources
4K. J’ai expliqué que charger autant de données sur le premier écran risquait de
ralentir l’accueil, en particulier sur téléphone. Nous avons conservé l’animation
image par image et choisi des versions allégées selon l’écran. La version
livrée le 3 décembre utilise du WebP en 1600 × 900 sur ordinateur et en 1280 × 720
sur mobile. Le mouvement réduit affiche directement une image fixe. La PR
consigne les essais navigateur et la recette du parcours sur les deux formats.
[Documentation des médias](../ANIMATIONS-HD.md) ·
[PR #51](https://github.com/Givaudan-Hackathon/hackathon-app/pull/51) ·
[Promotion #52](https://github.com/Givaudan-Hackathon/hackathon-app/pull/52)

## Une limite de nos critères d’acceptation avec Data

Le 2 décembre, nous avions besoin de noms d’arômes précis, de profils gustatifs
comparables et d’une provenance pour les repères marché. L’issue #44 a permis
d’expliciter ces attentes, notamment la règle selon laquelle le prix et le dosage
restent indisponibles en l’absence de valeur validée. La PR Data #45 a signalé
un écart concret. Le nouveau score de sucre des copies « classique » faisait
échouer sept tests de l’importeur, alors même que le contrat HTTP pouvait lire
les champs ajoutés. La PR #48 a raccordé le contrat Data, son import et son
usage côté React. Les cartes n’affichent un repère de comparaison que lorsque
la réponse permet cette comparaison. En production, la PR de promotion a gardé
la compatibilité avec le jeu V2.3 pour que le déploiement du code reste
indépendant de l’activation du jeu V2.4.
[Critères #44](https://github.com/Givaudan-Hackathon/hackathon-app/issues/44) ·
[Revue Data #45](https://github.com/Givaudan-Hackathon/hackathon-app/pull/45) ·
[Intégration #48](https://github.com/Givaudan-Hackathon/hackathon-app/pull/48) ·
[Promotion #50](https://github.com/Givaudan-Hackathon/hackathon-app/pull/50)

J’avais demandé des critères côté parcours. J’aurais dû faire inscrire plus
tôt les effets attendus sur l’import et choisir avec Data et Product un scénario
exact à rejouer. Un export pouvait passer ses contrôles généraux tout en
manquant la combinaison que Product voulait montrer. Le scénario yaourt,
mangue et passion, mûre et juteuse, onctueux, a ainsi nécessité un complément
au jeu initial. [Procédure et couverture du cache](../CACHE-PARCOURS.md)

## Ce que je ferais la prochaine fois

1. Valider une animation d’accueil sur ordinateur et sur un téléphone avant
   la production de tous les médias. Consigner dans le ticket la définition
   retenue, le poids réellement chargé et le comportement avec mouvement réduit.
2. Écrire avec Product et Data une entrée couverte et une entrée hors cache dès
   le cadrage. Exiger dans la PR Data le résultat du contrôle d’import et celui
   de ces deux scénarios.
3. Demander à Product de rejouer le pilote sur l’URL publique avant la livraison.
   Consigner le résultat et les limites acceptées dans le ticket de livraison.
