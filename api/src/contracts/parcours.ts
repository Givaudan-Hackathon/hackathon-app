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
  })
  .passthrough();

export const parcoursResponseSchema = z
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

export type ParcoursRequest = z.input<typeof parcoursRequestSchema>;
export type ParcoursResponse = z.output<typeof parcoursResponseSchema>;
