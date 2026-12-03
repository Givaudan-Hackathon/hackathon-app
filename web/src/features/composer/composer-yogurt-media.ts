import type { ComposerStep } from './composer-types.ts';

// Repères à partir de zéro, calibrés sur la nouvelle prise 4K.
export const yogurtMarks = {
  empty: 0,
  yogurt: 61,
  mango: 98,
  passion: 136,
  coulis: 176,
  sugar: 210,
  aroma: 239,
} as const;

const steps: readonly ComposerStep[] = [
  'produit',
  'envie',
  'gout',
  'nuance',
  'precisions',
  'recap',
];

export type YogurtAppearance = {
  target: number;
  tint: string | null;
  firm: boolean;
  sugarBlend: number;
};

export function yogurtVisualFor(
  step: ComposerStep | undefined,
  fruits: readonly string[],
  nuance: string | null | undefined,
  texture: string | null | undefined,
  sugar: string | null | undefined,
  loading = false,
): YogurtAppearance {
  const index = step ? steps.indexOf(step) : -1;
  const phase = index < 0 ? steps.length : index;
  let target: number = yogurtMarks.yogurt;
  if (phase >= 2 && fruits.includes('mangue')) {
    target = yogurtMarks.mango;
    if (fruits.includes('fruit-de-la-passion')) target = yogurtMarks.passion;
  }
  // Une prise continue ne peut pas sauter un ingrédient manquant.
  // Le coulis et le sucre suivent les deux fruits, jamais un fruit seul.
  const selectedNuance =
    nuance === 'mure' || nuance === 'acidulee' || nuance === 'exotique';
  if (phase >= 3 && target === yogurtMarks.passion && selectedNuance)
    target = yogurtMarks.coulis;
  if (
    phase >= 4 &&
    target === yogurtMarks.coulis &&
    (sugar === 'classique' || sugar === 'peu')
  )
    target = yogurtMarks.sugar;
  // La dernière prise contient tous les cristaux : ne pas la jouer pour
  // un choix sans sucre, peu sucré ou sans réponse.
  if (loading && target === yogurtMarks.sugar && sugar === 'classique')
    target = yogurtMarks.aroma;
  const tint =
    phase >= 3 && target >= yogurtMarks.coulis
      ? nuance === 'acidulee'
        ? 'hue-rotate(34deg) saturate(.85)'
        : nuance === 'exotique'
          ? 'hue-rotate(-26deg) saturate(1.06) brightness(.88)'
          : null
      : null;
  return {
    target,
    tint,
    firm: phase >= 4 && texture === 'ferme',
    sugarBlend: phase >= 4 && sugar === 'peu' ? 0.45 : 1,
  };
}
