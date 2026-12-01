// Les repères du catalogue proviennent des données du prototype et servent à guider la sélection.
import marketData from './catalog-market.json';
import type { ComposerDraft } from './composer-types.ts';

export const PRODUCTS = [
  {
    id: 'yaourt',
    label: 'Yaourt',
    article: 'un yaourt',
    market: 'Yaourts',
    sprite: 'pot-onctueux',
    color: '#f7c25e',
  },
  {
    id: 'yaourt-boire',
    label: 'Yaourt à boire',
    article: 'un yaourt à boire',
    market: 'Yaourts a boire et laits fermentes',
    sprite: 'bouteille',
    color: '#f78a6c',
  },
  {
    id: 'creme',
    label: 'Crème dessert',
    article: 'une crème dessert',
    market: 'Cremes dessert et entremets',
    sprite: 'creme',
    color: '#f6be2e',
  },
  {
    id: 'glace',
    label: 'Glace ou sorbet',
    article: 'une glace',
    market: 'Glaces et sorbets',
    sprite: 'glace',
    color: '#f57faa',
  },
  {
    id: 'soda',
    label: 'Boisson gazeuse',
    article: 'une boisson gazeuse',
    market: 'Sodas et limonades',
    sprite: 'canette',
    color: '#3cc0e0',
  },
  {
    id: 'the',
    label: 'Thé glacé',
    article: 'un thé glacé',
    market: 'Thes glaces',
    sprite: 'the',
    color: '#e39a2e',
  },
  {
    id: 'eau',
    label: 'Eau aromatisée',
    article: 'une eau aromatisée',
    market: 'Eaux aromatisees',
    sprite: 'eau',
    color: '#5ec2ec',
  },
  {
    id: 'sirop',
    label: 'Sirop',
    article: 'un sirop',
    market: 'Sirops',
    sprite: 'sirop',
    color: '#ec6260',
  },
  {
    id: 'vegetale',
    label: 'Boisson végétale',
    article: 'une boisson végétale',
    market: 'Boissons vegetales',
    sprite: 'brique',
    color: '#d9a867',
  },
] as const;

export const ENVIES = {
  ambiance: [
    {
      id: 'exotique',
      title: 'Exotique',
      color: '#ff9f1c',
      phrase: 'a un goût exotique',
      notes: ['Mangue', 'Fruit de la passion', 'Noix de coco', 'Ananas'],
    },
    {
      id: 'mer',
      title: 'Vacances au bord de la mer',
      color: '#3ec1d9',
      phrase: 'rappelle les vacances au bord de la mer',
      notes: ['Citron vert', 'Menthe douce', 'Pastèque', 'Fleur de sel'],
    },
    {
      id: 'enfance',
      title: 'Souvenir d’enfance',
      color: '#ff8db8',
      phrase: 'rappelle les goûters d’enfance',
      notes: ['Vanille', 'Caramel', 'Fraise bonbon', 'Chocolat au lait'],
    },
    {
      id: 'gourmand',
      title: 'Gourmand et réconfortant',
      color: '#e8891a',
      phrase: 'a un goût gourmand et réconfortant',
      notes: [
        'Pistache torréfiée',
        'Noisette',
        'Caramel beurre salé',
        'Cannelle',
      ],
    },
    {
      id: 'jardin',
      title: 'Fraîcheur du jardin',
      color: '#8ccb45',
      phrase: 'a la fraîcheur d’un jardin',
      notes: ['Pomme verte', 'Concombre', 'Basilic', 'Fleur de sureau'],
    },
    {
      id: 'hiver',
      title: 'Soirée d’hiver',
      color: '#db8550',
      phrase: 'rappelle une soirée d’hiver au coin du feu',
      notes: ['Marron glacé', 'Épices de Noël', 'Chocolat noir', 'Pomme cuite'],
    },
  ],
  voyage: [
    {
      id: 'italie',
      title: 'Italie',
      eyebrow: 'Europe',
      color: '#f7c92a',
      phrase: 'fait penser à l’Italie',
      notes: ['Pistache de Sicile', 'Citron', 'Amande', 'Café'],
    },
    {
      id: 'usa',
      title: 'États-Unis',
      eyebrow: 'Amérique du Nord',
      color: '#f46a6a',
      phrase: 'fait penser aux États-Unis',
      notes: [
        'Beurre de cacahuète',
        'Pâte à cookie',
        'Cerise-cola',
        'Noix de pécan caramélisée',
      ],
    },
    {
      id: 'maroc',
      title: 'Maroc',
      eyebrow: 'Afrique du Nord',
      color: '#f2a42c',
      phrase: 'fait penser au Maroc',
      notes: ['Menthe fraîche', 'Fleur d’oranger', 'Amande', 'Cannelle'],
    },
    {
      id: 'senegal',
      title: 'Sénégal',
      eyebrow: 'Afrique de l’Ouest',
      color: '#e9607e',
      phrase: 'fait penser au Sénégal',
      notes: ['Bissap', 'Gingembre', 'Bouye', 'Mangue'],
    },
    {
      id: 'cotedivoire',
      title: 'Côte d’Ivoire',
      eyebrow: 'Afrique de l’Ouest',
      color: '#d9862f',
      phrase: 'fait penser à la Côte d’Ivoire',
      notes: ['Cacao', 'Ananas', 'Noix de coco', 'Banane'],
    },
    {
      id: 'japon',
      title: 'Japon',
      eyebrow: 'Asie',
      color: '#a3cf52',
      phrase: 'fait penser au Japon',
      notes: ['Thé matcha', 'Yuzu', 'Sésame grillé', 'Fleur de cerisier'],
    },
    {
      id: 'mexique',
      title: 'Mexique',
      eyebrow: 'Amérique du Nord',
      color: '#f67c38',
      phrase: 'fait penser au Mexique',
      notes: ['Vanille', 'Chocolat épicé', 'Citron vert', 'Piment fumé'],
    },
    {
      id: 'iran',
      title: 'Iran',
      eyebrow: 'Moyen-Orient',
      color: '#e883ad',
      phrase: 'fait penser à l’Iran',
      notes: ['Pistache', 'Rose', 'Safran', 'Cardamome'],
    },
  ],
};

export const NUANCES = [
  {
    id: 'mure',
    title: 'Mûre et juteuse',
    detail: 'Comme une mangue bien mûre',
    term: 'mangue bien mûre et juteuse',
    image: '09-mangue-mure.jpg',
    color: '#fcd3a5',
  },
  {
    id: 'acidulee',
    title: 'Vive et acidulée',
    detail: 'Comme une mangue encore verte',
    term: 'mangue vive et acidulée',
    image: '10-mangue-acidulee.jpg',
    color: '#d6e6ac',
  },
  {
    id: 'exotique',
    title: 'Exotique et parfumée',
    detail: 'Avec une touche de passion',
    term: 'mangue exotique',
    image: '11-mangue-passion.jpg',
    color: '#f9c8b0',
  },
] as const;

export const TEXTURES = [
  {
    id: 'onctueux',
    title: 'Onctueux',
    detail: 'Comme un yaourt à la grecque',
    image: '12-yaourt-onctueux.jpg',
    color: '#f2e0bf',
  },
  {
    id: 'ferme',
    title: 'Ferme',
    detail: 'Comme un yaourt en pot',
    image: '13-yaourt-ferme.jpg',
    color: '#f3e6ab',
  },
] as const;

export const SUGARS = [
  { id: 'classique', label: 'Sucré comme d’habitude', term: '' },
  { id: 'peu', label: 'Peu sucré', term: 'avec peu de sucre' },
  { id: 'sans', label: 'Sans sucre ajouté', term: 'sans sucre ajouté' },
] as const;

const normalize = (text: string) =>
  text
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('’', "'");
const canonical = (text: string) => normalize(text).replace(/\s+/g, '-');
const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);
const bareProduct = (text: string) =>
  text
    .trim()
    .replace(
      /^(?:(?:une|un|des|du|de la|les|le|la)\s+|de l[’']\s*|l[’']\s*)/i,
      '',
    );

const ingredients = [
  ...marketData.referentiel,
  {
    id: 'menthe',
    label: 'Menthe',
    famille: 'Plantes',
    motifs: ['menthes?'],
    generique: false,
    pasApres: null,
  },
];
const ingredientById = new Map(
  ingredients.map((ingredient) => [ingredient.id, ingredient]),
);
const ingredientByLabel = new Map(
  ingredients.map((ingredient) => [canonical(ingredient.label), ingredient]),
);
const ingredientPatterns = ingredients
  .flatMap((ingredient) =>
    ingredient.motifs.map((pattern) => ({
      ingredient,
      pattern: new RegExp(`(?<![a-z])(?:${pattern})(?![a-z])`, 'g'),
      priority: pattern.length,
      excludedBy: ingredient.pasApres ? new RegExp(ingredient.pasApres) : null,
    })),
  )
  .sort((a, b) => b.priority - a.priority);

const productNames = [
  [/\bthe glace|ice tea|iced tea/, 'the'],
  [/yaourt.*boire|yop|lait fermente|kefir/, 'yaourt-boire'],
  [
    /yaourt.*(vegetal|soja|avoine|lait de coco|lait d'amande)|(vegetal|soja).*yaourt/,
    null,
  ],
  [/yaourt|yogourt|yoghourt|yogurt|fromage blanc|skyr/, 'yaourt'],
  [/creme dessert|flan|entremets|mousse|panna cotta|riz au lait/, 'creme'],
  [/(?<!cafe )\bglaces?\b|sorbet|esquimau|creme glacee/, 'glace'],
  [/soda|limonade|gazeu|petillant/, 'soda'],
  [/\bthe\b|infusion/, 'the'],
  [/\beau\b/, 'eau'],
  [/sirop/, 'sirop'],
  [/boisson vegetale|lait (d'|de )?(avoine|amande|soja|riz|coco)/, 'vegetale'],
] as const;

type Market = { n: number; top: string[]; aromes: Record<string, number> };
const markets: Record<string, Market> = marketData.marche;
export const allMarket: Market = marketData.marche.Tous;
export const marketAttribution =
  'Chiffres calculés sur le catalogue Open Food Facts du hackathon (licence ODbL).';

export function marketFor(product: string): Market {
  const match = PRODUCTS.find(({ id }) => id === product);
  return match ? markets[match.market] : allMarket;
}

export function productFromText(input: string): string {
  const value = input.trim().replace(/\s+/g, ' ');
  const known = productNames.find(([rule]) => rule.test(normalize(value)));
  return known?.[1] ?? value;
}

export function productLabel(product: string): string {
  const id = canonical(product);
  return (
    PRODUCTS.find(
      (choice) => choice.id === id || canonical(choice.label) === id,
    )?.label ?? capitalize(bareProduct(product))
  );
}

export function fruitLabel(fruit: string): string {
  const key = canonical(fruit);
  return (
    (ingredientById.get(key) ?? ingredientByLabel.get(key))?.label ??
    capitalize(fruit.trim())
  );
}

export function envieFor(id: string | null) {
  return [...ENVIES.ambiance, ...ENVIES.voyage].find(
    (envie) => envie.id === id,
  );
}

export function envieLabel(id: string): string {
  return envieFor(id)?.title ?? capitalize(id);
}

export function detectFruitIds(text: string): string[] {
  const normalized = normalize(text);
  let available = normalized;
  const matches: { id: string; index: number }[] = [];
  for (const { ingredient, pattern, excludedBy } of ingredientPatterns) {
    for (const match of available.matchAll(pattern)) {
      if (
        excludedBy?.test(
          normalized.slice(Math.max(0, match.index - 25), match.index),
        )
      )
        continue;
      matches.push({ id: ingredient.id, index: match.index });
      available =
        available.slice(0, match.index) +
        '#'.repeat(match[0].length) +
        available.slice(match.index + match[0].length);
    }
  }
  const ids = [
    ...new Set(matches.sort((a, b) => a.index - b.index).map(({ id }) => id)),
  ];
  const specificFamilies = new Set(
    ids.flatMap((id) => {
      const ingredient = ingredientById.get(id);
      return ingredient && !ingredient.generique ? [ingredient.famille] : [];
    }),
  );
  return ids.filter((id) => {
    const ingredient = ingredientById.get(id);
    return !ingredient?.generique || !specificFamilies.has(ingredient.famille);
  });
}

export function tasteTerms(tastes: string): string[] {
  return tastes
    .split(/\s*(?:[,;+/]|\bet\b)\s*/i)
    .map((term) => term.trim())
    .filter(Boolean);
}

export function effectiveFruits(
  fruits: readonly string[],
  q1: ComposerDraft['q1'],
): string[] {
  return q1 === 'exotique' &&
    fruits.includes('mangue') &&
    !fruits.includes('fruit-de-la-passion')
    ? [...fruits, 'fruit-de-la-passion']
    : [...fruits];
}

const frenchList = new Intl.ListFormat('fr', {
  style: 'long',
  type: 'conjunction',
});
const MAX_DESCRIPTION_LENGTH = 500;

export function buildDescription(draft: ComposerDraft): string {
  if (!draft.product) return '';
  const product = PRODUCTS.find(({ id }) => id === draft.product);
  const texture = draft.product === 'yaourt' ? draft.q2 : null;
  const sugar = SUGARS.find(({ id }) => id === draft.sugar);
  const article = product?.article ?? draft.product;
  let sugarTerm: string | undefined = sugar?.term;
  if (sugar?.id === 'peu') {
    if (/^(une|la) /i.test(article)) sugarTerm = 'peu sucrée';
    else if (/^(un|le|du) /i.test(article)) sugarTerm = 'peu sucré';
  }
  const adjectives = [texture, sugarTerm].filter(Boolean);
  const prefix = capitalize(
    [article, adjectives.join(' et ')].filter(Boolean).join(' '),
  );
  const nuance = draft.fruits.includes('mangue')
    ? NUANCES.find(({ id }) => id === draft.q1)
    : null;
  const terms = effectiveFruits(draft.fruits, draft.q1)
    .map((fruit) =>
      fruit === 'mangue' && nuance
        ? nuance.term
        : fruitLabel(fruit).toLowerCase(),
    )
    .concat(tasteTerms(draft.tastes).map((taste) => taste.toLowerCase()));
  const uniqueTerms = [...new Set(terms)];
  const notes = frenchList.format(
    uniqueTerms.map((term) =>
      /^[aeiouàâäéèêëîïôöùûüœ]|^h(?:ibiscus|erbe|uile)/i.test(term)
        ? `d’${term}`
        : `de ${term}`,
    ),
  );
  const envie = envieFor(draft.envie);
  const sentence = envie
    ? `${prefix}, qui ${envie.phrase}${notes ? `, avec des notes ${notes}` : ''}.`
    : `${prefix}${notes ? ` au goût ${notes}` : ''}.`;
  return sentence.length <= MAX_DESCRIPTION_LENGTH
    ? sentence
    : `${prefix} au goût ${uniqueTerms.join(', ')}.`;
}
