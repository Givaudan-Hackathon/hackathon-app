import {
  PRODUCTS,
  SUGARS,
  TEXTURES,
  detectFruitIds,
  envieFor,
  fruitLabel,
  productLabel,
  tasteTerms,
} from './catalog.ts';
import type { ComposerDraft, ComposerStep } from './composer-types.ts';

// Teintes des ingrédients relevées sur les visuels du prototype.
const fruitHues: Readonly<Record<string, string>> = {
  abricot: '#f4a629',
  acai: '#8e3b8f',
  acerola: '#e4342a',
  agrumes: '#f1a013',
  ananas: '#eccc58',
  aronia: '#5e3a7e',
  banane: '#f2cf3e',
  bergamote: '#dad156',
  canneberge: '#d11022',
  carotte: '#eb6b15',
  cassis: '#5e2a6e',
  cedrat: '#edbe1f',
  cerise: '#d12f4a',
  'citron-vert': '#a9d153',
  citron: '#f2d23a',
  clementine: '#f59110',
  coco: '#c99a6b',
  coing: '#dca73b',
  combava: '#9fd147',
  concombre: '#7ed14c',
  courge: '#de5f16',
  datte: '#b9773f',
  figue: '#94467a',
  fraise: '#dd3b27',
  framboise: '#d12553',
  'fruit-de-la-passion': '#d18c17',
  'fruit-du-dragon': '#de1e65',
  'fruits-exotiques': '#eba214',
  'fruits-rouges': '#d11522',
  goji: '#d13922',
  goyave: '#e86f7e',
  grenade: '#d11b26',
  grenadine: '#d11022',
  groseille: '#d10513',
  kiwi: '#9cc23b',
  litchi: '#e07a86',
  mandarine: '#da6915',
  mangue: '#ee9000',
  melon: '#f39c39',
  mirabelle: '#e6b01e',
  multifruits: '#f1a62f',
  mure: '#5b2e63',
  myrtille: '#4e5bc0',
  nectarine: '#f8b43a',
  'orange-sanguine': '#d13218',
  orange: '#f08f0b',
  pamplemousse: '#e1513b',
  papaye: '#ec6a0f',
  pasteque: '#e3483d',
  peche: '#f6ae34',
  poire: '#c9cf4a',
  pomme: '#d10d20',
  prune: '#7a3e8a',
  raisin: '#8c3f7a',
  rhubarbe: '#db6357',
  yuzu: '#e9c21f',
  menthe: '#5fbf77',
  vanille: '#e8ca8c',
  caramel: '#c77c36',
  chocolat: '#86503a',
  pistache: '#a6bb68',
  noisette: '#b58962',
  amande: '#d5b28b',
  cafe: '#88634c',
};

// Les cinq anciens visuels WebP peuvent aussi être sollicités par un libellé anglais.
const ingredientAliases: Readonly<Record<string, string>> = {
  lemon: 'citron',
  lime: 'citron-vert',
  grapefruit: 'pamplemousse',
  vanilla: 'vanille',
  strawberry: 'fraise',
};

const mango = {
  mure: { hue: '#ee9000', word: 'Juteuse' },
  acidulee: { hue: '#b5c93a', word: 'Acidulée' },
  exotique: { hue: '#e8743b', word: 'Exotique' },
};

const shortEnvies: Readonly<Record<string, string>> = {
  mer: 'Bord de mer',
  enfance: 'Enfance',
  gourmand: 'Gourmand',
  jardin: 'Jardin',
  hiver: 'Hiver',
};

function readableHue(hex: string) {
  const values = hex
    .slice(1)
    .match(/.{2}/g)
    ?.map((pair) => Number.parseInt(pair, 16) / 255);
  if (!values) return hex;
  const [red, green, blue] = values.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  // Les scènes gardent le texte foncé, même pour les fruits aux couleurs les plus profondes.
  return luminance < 0.24 ? `color-mix(in oklab, ${hex} 62%, white)` : hex;
}

function ingredientHue(note: string): string | undefined {
  const key = note
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, '-');
  return [key, ...detectFruitIds(note), key.split('-')[0]]
    .map((id) => {
      const canonical = Object.hasOwn(ingredientAliases, id)
        ? ingredientAliases[id]
        : id;
      return Object.hasOwn(fruitHues, canonical)
        ? fruitHues[canonical]
        : undefined;
    })
    .find(Boolean);
}

function selectedIngredients(draft: ComposerDraft): string[] {
  return [...draft.fruits, ...tasteTerms(draft.tastes)];
}

/** L'ingrédient sélectionné le plus récemment pilote la scène, sans modifier l'ordre du brief. */
export function nextThemeIngredient(
  previous: ComposerDraft,
  next: ComposerDraft,
  active?: string,
): string | undefined {
  const before = new Set(selectedIngredients(previous));
  const after = selectedIngredients(next);
  const added = after.findLast((ingredient) => !before.has(ingredient));
  return added ?? (active && after.includes(active) ? active : after.at(-1));
}

export function compositionTheme(
  draft: ComposerDraft,
  step: ComposerStep,
  ingredient?: string,
) {
  const product = PRODUCTS.find(({ id }) => id === draft.product);
  const envy = envieFor(draft.envie);
  const selected = selectedIngredients(draft);
  const active =
    ingredient && selected.includes(ingredient) ? ingredient : selected.at(-1);
  const nuance =
    draft.fruits.includes('mangue') && draft.q1 && draft.q1 !== 'nsp'
      ? mango[draft.q1]
      : null;
  const productHue = product?.color ?? '#f5893d';
  const envyHue = envy?.color ?? productHue;
  const activeHue = (active && ingredientHue(active)) || envyHue;
  const baseWord = draft.product ? productLabel(draft.product) : undefined;
  const envyWord = envy && (shortEnvies[envy.id] ?? envy.title);
  if (step === 'produit')
    return { hue: readableHue(productHue), word: baseWord };
  if (step === 'envie')
    return { hue: readableHue(envyHue), word: envyWord ?? baseWord };
  const notes = (active && fruitLabel(active)) || envyWord || baseWord;
  if (step === 'gout') return { hue: readableHue(activeHue), word: notes };
  if (step === 'nuance')
    return {
      hue: readableHue(nuance?.hue ?? activeHue),
      word: nuance?.word ?? notes,
    };
  const hue = readableHue(nuance?.hue ?? activeHue);
  const texture = TEXTURES.find(({ id }) => id === draft.q2)?.title;
  const sugar = SUGARS.find(({ id }) => id === draft.sugar)?.label;
  return { hue, word: texture ?? sugar ?? nuance?.word ?? notes };
}

/** La couleur suit l'arôme retenu, puis les préférences déjà exprimées. */
export function recommendationHue(
  draft: ComposerDraft,
  aromas: readonly string[] = [],
  label = '',
): string {
  const notes = [
    ...aromas,
    label,
    ...(draft.fruits.length ? [] : tasteTerms(draft.tastes)),
  ].filter(Boolean);
  for (const note of notes) {
    const hue = ingredientHue(note);
    if (hue) return readableHue(hue);
  }
  return compositionTheme(draft, 'recap').hue;
}
