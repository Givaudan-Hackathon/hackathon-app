import { z } from 'zod';

// À exécuter avant la création des schémas de validation du parcours.
// Le navigateur garde une CSP stricte, sans autoriser l'évaluation de code.
z.config({ jitless: true });
