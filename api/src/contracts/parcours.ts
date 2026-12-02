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
const aromaSchema = z
  .object({
    id: z.string().min(1),
    rang: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    label: z.string().min(1),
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
