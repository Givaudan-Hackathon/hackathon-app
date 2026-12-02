# Consignes de l’interface web

Portée : `web/`. Lire aussi les règles communes dans `../AGENTS.md` et les
décisions dans `../docs/adr/`. Ce fichier est maintenu par les Tech leads.

## Skills obligatoires

Pour tout travail sur l’interface, lire et appliquer les `SKILL.md` suivants
(version installée, sinon source liée), ainsi que leurs ressources pertinentes :

- [frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) : conception et direction visuelle.
- [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/blob/main/skills/react-best-practices/SKILL.md) : développement React ; appliquer les règles pertinentes pour Vite.
- [interface-design](https://github.com/Dammyjay93/interface-design/blob/2f9be3206855bcb2d1d0af262c8bae25cba6658d/.claude/skills/interface-design/SKILL.md) : conserver la direction Atelier validée, avec fiche sensorielle et brief.
- [web-design-guidelines](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md) : revue UX, accessibilité et interactions avant livraison.

Pour exploiter Figma, lire aussi `figma:figma-design-to-code` avant
`get_design_context`. Les maquettes cadrent le parcours ; les améliorations
visuelles et UX sont encouragées. Le prototype vise uniquement le petit client ;
le dépôt d’une demande reste distinct de son acceptation commerciale.

## Architecture du prototype

Lire [le cadrage web](../docs/ARCHITECTURE-WEB.md) avant le ticket #20 : état du
parcours, adaptateurs, contrat Data et images de démonstration. Le ticket #19
porte le cadrage ; le ticket #20 installe React/Tailwind ; #32 et #33 ajoutent le HTTP et l’atelier dans la même PR #28 à la demande de Christopher.
Le périmètre vise le petit client ; brouillon Data,
dépôt applicatif et acceptation commerciale restent des états distincts.

## Lancer et vérifier

- Depuis la racine : `npm run dev -w web` pour Vite sur 5173, puis `npm run build -w web` pour le bundle.
- La CI reste définie dans `../.github/workflows/ci.yml` ; lancer aussi les contrôles racine avant la PR.
- `npm run typecheck -w web` vérifie TypeScript ; le build Vite reste distinct. `npm test -w web` lance les tests métier avec Node 24 ; `npm run test:e2e -w web` vérifie le parcours avec Playwright, après installation de Chromium.
- `GIVAUDAN_TEST_PORT=5184 npm run test:e2e` utilise un serveur de test distinct, sans réutiliser le prototype déjà ouvert sur 5173.

## Code actuel et évolution

- `index.html` charge `src/main.tsx` ; `src/features/composer/ComposerApp.tsx` compose le parcours React/Tailwind. Les visuels et les fontes sont locaux.
- `diagnostic.html` conserve le test API chargé par `src/main.ts`. Ne pas confondre cet écran technique avec le prototype client.
- `vite.config.ts` conserve le port 5173 et le proxy `/api` vers Nest (`API_PROXY_TARGET`, 3000 par défaut). Les routes réelles du socle restent décrites dans `../openapi.yaml`.
- Le parcours « Composer un arôme » appelle `POST /api/parcours` via `src/services/parcours-service.ts` avec le contrat Zod partagé `../api/src/contracts/parcours.ts`. L’échec d’une requête conserve la composition et propose de réessayer. En local, Nest relaie les appels vers Python. En mode public, Nest lit le cache versionné. Indiquer la provenance ; le titre des recommandations reflète les goûts réellement pris en compte. Ne pas présenter un résultat partiel comme une correspondance exacte.
- Le guidage d’entrée utilise `GET /api/parcours/config` : la fenêtre d’introduction est réservée au mode cache, et l’encadré détaillé est réservé aux résultats sans recommandation. Les goûts proposés en mode cache sont ceux de la demande recommandée du manifeste actif. Dans les deux modes, les estimations tarifaires peuvent utiliser des valeurs de démonstration stables, explicitement fictives et non contractuelles, indépendantes de Data. Les valeurs fictives explicitement fournies par Data restent prioritaires. V2.4 permet d’afficher nom_arome (repli label pour V2.3) et les marqueurs du profil_demande indicatif, seulement pour les scores précisés et une réponse directe ou exacte du cache. Les conseils d’utilisation et repères marché sont conservés dans le contrat mais ne sont pas affichés sur les cartes selon Product.
- `VITE_CONVERSATION_MODE=demo` charge explicitement l’ancien atelier conversationnel simulé. Ses sources et son contrat `/api/conversation` restent distincts du parcours « Composer un arôme ».
- Le contrat pur Zod `../api/src/contracts/conversation.ts` est partagé par Nest et React, via `src/services/conversation-service.ts`. Il préserve les champs Data additionnels ; afficher les réponses en texte, sans HTML injecté. Une correction invalide les résultats dépendants.
- Afficher les recommandations, la provenance, les remarques et le cas `sans_resultat` renvoyés par Data. Les profils indicatifs de la banque DEMO doivent être identifiés comme fictifs. L’étape Coordonnées garde son formulaire dans le navigateur.
- Les images Data HTTP(S) sont acceptées ; les PNG de `src/assets/` sont associés au nom d’arôme en minuscules, sans accents, avec des tirets entre les mots. Un remplacement neutre est prévu.
- Conserver les mentions de démonstration, l’attribution reçue et la distinction brouillon/dépôt/commande ; le MVP ne transmet rien à un commercial et ne persiste pas les coordonnées.
