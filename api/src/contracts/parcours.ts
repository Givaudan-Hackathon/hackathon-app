import { z } from 'zod';

export const parcoursRequestSchema = z
  .object({
    product: z.string().min(2).max(100),
    fruits: z.array(z.string()).max(4).default([]),
    tastes: z.string().max(200).nullish(),
    q1: z.enum(['mure', 'acidulee', 'exotique', 'nsp']).nullish(),
    q2: z.enum(['onctueux', 'ferme']).nullish(),
    sugar: z.enum(['classique', 'peu', 'sans']).nullish(),
    desc: z.string().max(500).nullish(),
  })
  .refine(
    ({ fruits, tastes }) =>
      fruits.some((fruit) => fruit.trim()) || Boolean(tastes?.trim()),
  );

const profileScoreSchema = z.number().int().min(1).max(5);

// Les ajouts V2.4 restent optionnels pour pouvoir lire aussi le cache V2.3
// actif pendant une mise à jour progressive ou un rollback.
const requestProfileSchema = z
  .object({
    Fruité: profileScoreSchema,
    Sucré: profileScoreSchema.nullable(),
    Acidulé: profileScoreSchema.nullable(),
  })
  .passthrough();

const marketCountSchema = z.number().int().nonnegative();
const marketReferenceSchema = z
  .object({
    type_produit: z.string().nullable(),
    categorie: z.array(z.string()),
    nb_produits_du_type: marketCountSchema,
    nb_produits_etudies: marketCountSchema,
    aromes_observes: z
      .array(
        z
          .object({
            arome: z.string(),
            nb_produits: marketCountSchema,
          })
          .passthrough(),
      )
      .max(5),
    arome_principal: z
      .object({
        arome: z.string(),
        nb_produits_du_type: marketCountSchema,
      })
      .passthrough(),
    provenance: z
      .object({
        source: z.string().min(1),
        licence: z.string().min(1),
        export: z.string(),
        revision: z.string(),
        date: z.string(),
        nb_produits_catalogue: marketCountSchema,
        catalogue_utilise: z.enum(['complet', 'echantillon']),
        nb_produits_catalogue_utilise: marketCountSchema,
      })
      .passthrough(),
  })
  .passthrough();
export type ParcoursRequestProfile = z.output<typeof requestProfileSchema>;
const aromaSchema = z
  .object({
    id: z.string().min(1),
    rang: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    label: z.string().min(1),
    nom_arome: z.string().trim().min(1).optional(),
    conseil_utilisation: z.string().optional(),
    conseil_detail: z.string().nullable().optional(),
    profil_sur_5_statut: z.enum(['fictif', 'indisponible']).optional(),
    aromes: z.array(z.string()),
    proximite: z.enum(['Très proche', 'Proche', 'Alternative']),
    description: z.string(),
    explication: z.string(),
    profil_sur_5: z
      .object({
        Fruité: profileScoreSchema,
        Sucré: profileScoreSchema,
        Acidulé: profileScoreSchema,
      })
      .passthrough()
      .nullable(),
    usage: z.string(),
    references: z.array(z.string()),
    sans_reference: z.array(z.string()),
    nb_produits_marche: z.number().int().nonnegative(),
    prix_euro_kg: z.number().finite().positive().nullish(),
    dosage_pct: z.number().finite().positive().max(100).nullish(),
    prix_dosage_statut: z.enum(['indisponible', 'fictif']).optional(),
  })
  .passthrough();

export const parcoursDataResponseSchema = z
  .object({
    compris: z
      .object({
        type_produit: z.string().nullable(),
        aromes: z.array(z.string()),
        contraintes: z.array(z.string()),
      })
      .passthrough(),
    nb_produits_etudies: z.number().int().min(0).max(50),
    aromes: z
      .array(aromaSchema)
      .length(3)
      .refine(
        (aromes) =>
          aromes.every((arome, index) => arome.rang === index + 1) &&
          new Set(aromes.map((arome) => arome.id)).size === aromes.length,
      ),
    profil_demande: requestProfileSchema.optional(),
    profil_demande_statut: z.literal('indicatif').optional(),
    reperes_marche: marketReferenceSchema.optional(),
    sans_resultat: z.boolean(),
    remarques: z.array(z.string()),
    version_modele: z.string().min(1),
    attribution: z.string().min(1),
  })
  .passthrough();

// Les métadonnées de provenance sont ajoutées par Nest, jamais par Data.
const ignoredFieldSchema = z.enum([
  'fruits',
  'q1',
  'q2',
  'sugar',
  'desc',
  'tastes',
]);
const cacheVersionSchema = z.string().min(1);
const cacheGuideChoicesSchema = z
  .array(z.string().min(1).max(160))
  .min(1)
  .max(8);
export const parcoursCacheGuideSchema = z.object({
  cle: z.string().min(1).max(500),
  choix: cacheGuideChoicesSchema,
});

export const parcoursConfigSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('direct') }),
  z.object({
    mode: z.literal('cache'),
    choix_recommandes: cacheGuideChoicesSchema.optional(),
    fruits_recommandes: z.array(z.string().min(1)).min(1).max(4).optional(),
  }),
]);
export type ParcoursConfig = z.output<typeof parcoursConfigSchema>;

const exactCacheSchema = z.object({
  statut: z.literal('exact'),
  version: cacheVersionSchema,
  champs_ignores: z.array(ignoredFieldSchema).length(0),
});
const partialCacheSchema = z.object({
  statut: z.literal('partiel'),
  version: cacheVersionSchema,
  champs_ignores: z.array(ignoredFieldSchema).min(1),
  choix_recommandes: cacheGuideChoicesSchema.optional(),
});
const absentCacheSchema = z.object({
  statut: z.literal('absent'),
  version: cacheVersionSchema,
  champs_ignores: z.array(ignoredFieldSchema).length(0),
  choix_recommandes: cacheGuideChoicesSchema.optional(),
});

export const parcoursResponseSchema = z.union([
  // Provenance facultative pour les réponses et fixtures historiques.
  parcoursDataResponseSchema.extend({
    provenance: z.literal('direct').optional(),
    cache: z.never().optional(),
  }),
  parcoursDataResponseSchema.extend({
    provenance: z.literal('cache'),
    cache: z.union([exactCacheSchema, partialCacheSchema]),
  }),
  // Aucun calcul de recommandations n'a été effectué pour une demande hors cache.
  parcoursDataResponseSchema.extend({
    provenance: z.literal('cache'),
    cache: absentCacheSchema,
    nb_produits_etudies: z.literal(0),
    aromes: z.array(aromaSchema).length(0),
    sans_resultat: z.literal(true),
  }),
]);

export type ParcoursRequest = z.input<typeof parcoursRequestSchema>;
export type ParcoursDataResponse = z.output<typeof parcoursDataResponseSchema>;
export type ParcoursResponse = z.output<typeof parcoursResponseSchema>;
export type ParcoursIgnoredField = z.output<typeof ignoredFieldSchema>;
