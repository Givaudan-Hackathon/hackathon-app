import {
  PRODUCTS,
  SUGARS,
  TEXTURES,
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

export function compositionTheme(draft: ComposerDraft, step: ComposerStep) {
  const product = PRODUCTS.find(({ id }) => id === draft.product);
  const envy = envieFor(draft.envie);
  const fruit = draft.fruits[0];
  const nuance =
    draft.fruits.includes('mangue') && draft.q1 && draft.q1 !== 'nsp'
      ? mango[draft.q1]
      : null;
  const hue = readableHue(
    nuance?.hue ??
      fruitHues[fruit] ??
      envy?.color ??
      product?.color ??
      '#f5893d',
  );
  const baseWord = draft.product ? productLabel(draft.product) : undefined;
  const envyWord = envy && (shortEnvies[envy.id] ?? envy.title);
  if (step === 'produit') return { hue, word: baseWord };
  if (step === 'envie') return { hue, word: envyWord ?? baseWord };
  const fruitWord = fruit ? fruitLabel(fruit) : tasteTerms(draft.tastes)[0];
  const notes = fruitWord ?? envyWord ?? baseWord;
  if (step === 'gout') return { hue, word: notes };
  if (step === 'nuance') return { hue, word: nuance?.word ?? notes };
  const texture = TEXTURES.find(({ id }) => id === draft.q2)?.title;
  const sugar = SUGARS.find(({ id }) => id === draft.sugar)?.label;
  return { hue, word: texture ?? sugar ?? nuance?.word ?? notes };
}
