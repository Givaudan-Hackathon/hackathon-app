# Préparer le cache du parcours pour Render et Neon

Cette procédure concerne le parcours structuré `POST /api/parcours`, pas
la route conversationnelle historique. Elle complète les
[ADR de déploiement](adr/0011-deploiement.md) et de [cache](adr/0012-cache-conversationnel.md).

## Vérification publique du 6 décembre 2026

L’API publique indique le mode `cache` et le jeu actif
`parcours-2026-12-03-v2.4.0-pilote-v1`. Le pilote yaourt, mangue et fruit de la
passion a renvoyé trois pistes, avec un résultat exact et la provenance
« catalogue complet ». Une demande synthétique hors couverture a renvoyé
zéro piste et le statut `absent`. Le parcours pilote est allé jusqu’à « Demande
simulée » dans les tests navigateur sur ordinateur et mobile.

## Jeu livré par Data

L’export de la PR #45 (V2.4), dans `data-brique/data/cache_parcours/`, contient
un manifeste et 9 fichiers de réponses (1 946 entrées, 2 N0, 486 N1 et
1 458 N2). Il enrichit les réponses sans changer leurs clés. La version du
modèle `v2.4.0-parcours` n’est pas l’identifiant du jeu.

La version publique précédente, `parcours-2026-12-02-v2.3.0-pilote-v1`, reste
lisible par le nouveau code et doit être conservée pour le rollback. Le
jeu public observé le 6 décembre est `parcours-2026-12-03-v2.4.0-pilote-v1`. Les 486 copies « classique » restent identiques à N1 :
`profil_demande.Sucré` est null (non précisé).

La clé Data est `produit|fruit1|fruit2|sucre`, avec `-` pour une valeur
absente. Le lecteur vérifie également la demande enregistrée (nuance,
texture, goûts libres et description). Il privilégie les réponses complètes.
À défaut, une réponse portant sur le premier fruit seulement ou omettant une
précision non disponible est affichée **comme partielle**, avec les champs
non pris en compte. Les choix originaux restent dans la composition.

Une contrainte de sucre « peu » ou « sans » ne peut jamais être supprimée
pour produire un résultat. Les goûts libres et contraintes écrites non
couverts ne sont pas remplacés silencieusement. Une demande hors cache
conserve ses choix et peut être modifiée, ou orientée vers un expert
(simulation). Aucun calcul IA n’est exécuté en production.

**Limite de l’export original :** le parcours pilote yaourt, mangue +
passion, mûre et juteuse, onctueux, n’a pas de réponse exacte. Les deux
exemples N0 sont yaourt mangue + coco peu sucré et glace mangue + passion
sans sucre, avec leurs précisions et descriptions propres.

## Complément du parcours pilote (à valider)

Conserver les réponses de Myriem et compléter le pilote en appelant le
service Data local actuel. Le script ne modifie ni le code Data, ni
l’export d’origine, ni PostgreSQL. Il calcule huit réponses N0 (les deux
ordres de sélection des fruits × les quatre valeurs possibles du sucre,
y compris aucune sélection), avec les précisions validées et sans texte
libre supplémentaire. Le manifeste référence le parcours recommandé.

```bash
# URL du service Data local, à adapter au port exposé.
node --env-file=.env scripts/preparer-cache-pilote.mjs \
  --data-url http://127.0.0.1:8000 --output .scratch/cache-v24-pilote
npm run cache:import -- --version parcours-2026-12-03-v2.4.0-pilote-v1 \
  --source .scratch/cache-v24-pilote --check
```

La nouvelle version contient 1 954 réponses. Data et Product doivent
valider le contenu des huit nouvelles recommandations et conserver cet
export exact avant import. Un parcours non couvert ou partiel reste
explicitement signalé ; les choix recommandés proviennent du manifeste
actif. Les autres réponses exactes restent utilisables. En développement,
aucune lecture du cache n’est effectuée.

Le catalogue du pilote doit correspondre à celui de l'export Data
(`complet` pour la PR #45). Si le poste ne dispose pas des vecteurs
`bge-m3_complet.npz`, les tests peuvent utiliser l'API Data en mode
échantillon avec l'option explicite `--recette-echantillon`. Ce jeu porte
le marqueur `recette_uniquement` et l'importeur refuse de l'importer sur
une base distante ; il n'est jamais à activer dans Neon ou Render.

```bash
node --env-file=.env scripts/preparer-cache-pilote.mjs --data-url http://127.0.0.1:8000 \
  --output .scratch/cache-v24-recette --recette-echantillon
npm run cache:import -- --version parcours-recette-v2.4.0-echantillon \
  --source .scratch/cache-v24-recette --local
```

Après cette validation, utiliser le même dossier **de production** et le même identifiant
pour l’import réel en retirant `--check` de la seconde commande. Activer
seulement ensuite la version correspondante dans Render. Cette génération
ne doit pas être exécutée automatiquement au démarrage de production.

## Appliquer la migration et importer (après revue)

Depuis le dev container ou un terminal Ubuntu avec Node 24 et psql,
à la racine du dépôt, après génération et revue du complément :

```bash
npm ci
npm run cache:import -- --version parcours-2026-12-03-v2.4.0-pilote-v1 \
  --source .scratch/cache-v24-pilote --check
```

Cette commande vérifie le manifeste, le contenu et l’unicité des clés, les
réponses conformes au contrat Data, les copies N2 et l’empreinte SHA-256
du jeu, sans se connecter à une base.

Après validation du jeu par les équipes, utiliser d’abord une base d’essai
PostgreSQL 17. Dans Neon, prendre la connexion directe TLS du rôle
d’administration/migration. Ne pas utiliser les identifiants de production
dans les fichiers versionnés ni dans les journaux. Les rôles applicatif et
migration doivent être distincts ; créer un rôle de connexion dédié à
l’application avec le fournisseur et un mot de passe fort.

```bash
# Saisir le secret sans l’afficher, sans le conserver dans l’historique.
read -rsp 'Connexion migration PostgreSQL directe TLS : ' DATABASE_MIGRATION_URL
echo
export DATABASE_MIGRATION_URL
# L’URL doit inclure sslmode=verify-full ; utiliser le TLS vérifié.
psql "$DATABASE_MIGRATION_URL" -v ON_ERROR_STOP=1 \
  -f db/migrations/001-parcours-cache.sql
# Remplacer app_reader par le nom réel du rôle applicatif dédié.
psql "$DATABASE_MIGRATION_URL" -v ON_ERROR_STOP=1 -v reader_role=app_reader \
  -f db/roles/parcours-cache-lecture.sql
npm run cache:import -- --version parcours-2026-12-03-v2.4.0-pilote-v1 \
  --source .scratch/cache-v24-pilote
# Une deuxième exécution du même import vérifie son idempotence.
npm run cache:import -- --version parcours-2026-12-03-v2.4.0-pilote-v1 \
  --source .scratch/cache-v24-pilote
unset DATABASE_MIGRATION_URL
```

La migration n’efface ni les données existantes ni la table historique
`questions`. L’import est transactionnel. La répétition avec un export
identique est sans effet ; un changement de contenu avec le même nom de jeu
est refusé. Pour une nouvelle génération Data, créer un nouvel identifiant de
jeu, conserver le précédent et activer la nouvelle version après recette.

Le script de droits accorde SELECT uniquement sur les tables du cache au rôle
dédié ; vérifier que ce rôle n’est ni propriétaire, ni membre d’un rôle
privilégié. La migration, les droits et l’import ne sont jamais lancés par
Render au démarrage de NestJS.

## Activer dans Render (après validation de la PR)

| Paramètre              | Valeur                                                    |
| ---------------------- | --------------------------------------------------------- |
| Branche                | `main`                                                    |
| Dockerfile             | `./Dockerfile.production`                                 |
| APP_MODE               | `public-demo` (défaut Dockerfile)                         |
| NODE_ENV               | `production`                                              |
| DATABASE_URL           | Connexion Neon du rôle de lecture, secrète                |
| PARCOURS_CACHE_VERSION | `parcours-2026-12-03-v2.4.0-pilote-v1` (après validation) |
| Health Check Path      | `/api/health/live`                                        |

Activer uniquement le jeu complet validé, après import et avant le déploiement qui le présente. Si le catalogue complet du pilote n’est pas disponible, déployer le nouveau front avec le jeu V2.3 actif, puis activer V2.4 séparément après validation. Le mode de
développement conserve le relais Nest vers Python et ne lit pas le cache.
Aucun secret Data/IA n’est requis dans Render pour ce parcours.

## Recette

- Construire et exécuter `Dockerfile.production`, vérifier `/api/health/live`,
  `/api/health` et les ressources statiques par la même origine.
- En mode public, rechercher le pilote mangue + passion, mûre et juteuse,
  onctueux avec le jeu complété, une autre composition couverte (glace,
  banane, sans sucre), une composition partielle (autre nuance du pilote)
  et une demande libre non couverte. Vérifier les messages, le guidage,
  la provenance, les trois cartes quand une réponse existe et l’absence
  de cartes sinon.
- Rejouer le parcours jusqu’à la confirmation simulée, puis les retours par
  les étapes. Vérifier les formats ordinateur/mobile et les routes
  de diagnostic indisponibles en public.
- Vérifier une requête invalide (422), une version non importée (503)
  et la distinction avec un parcours hors cache (200 sans recommandation).
- Redémarrer le conteneur : la version activée et les données persistent.
- Vérifier la connexion SQL TLS, les permissions de lecture, l’absence de
  fichiers d’environnement et de secrets dans l’image, les journaux
  et la consommation mémoire. Rejouer deux parcours différents en parallèle.
- En développement, vérifier le relais réel vers Data/Python.

Après validation de la version, promouvoir `develop` vers `main` par PR.
Contrôler la recette sur Render et relever la version de déploiement.
Pour revenir en arrière, restaurer le déploiement applicatif précédent et,
si nécessaire, la variable du jeu précédemment validé, sans supprimer les
versions du cache. Aucun import en production n’est requis pour les tests
de recette locale.
