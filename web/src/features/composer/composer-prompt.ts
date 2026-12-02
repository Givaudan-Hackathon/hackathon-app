import {
  PRODUCTS,
  NUANCES,
  SUGARS,
  TEXTURES,
  effectiveFruits,
  envieFor,
  fruitLabel,
  productLabel,
  tasteTerms,
} from './catalog.ts';
import type { ComposerDraft } from './composer-types.ts';

const formatTasteList = new Intl.ListFormat('fr-FR', {
  type: 'conjunction',
});

export function recapPrompt(draft: ComposerDraft) {
  const product = PRODUCTS.find(({ id }) => id === draft.product);
  const envy = envieFor(draft.envie);
  const tastes = [
    ...effectiveFruits(draft.fruits, draft.q1).map((fruit) =>
      fruitLabel(fruit).toLocaleLowerCase('fr-FR'),
    ),
    ...tasteTerms(draft.tastes),
  ];
  const nuance = draft.fruits.includes('mangue')
    ? NUANCES.find(({ id }) => id === draft.q1)
    : undefined;
  const texture =
    draft.product === 'yaourt'
      ? TEXTURES.find(({ id }) => id === draft.q2)
      : undefined;
  const sugar = SUGARS.find(({ id }) => id === draft.sugar);

  return [
    `Je prépare ${product?.article ?? `un produit de type « ${productLabel(draft.product)} »`}.`,
    tastes.length &&
      `Je recherche un arôme aux notes suivantes : ${formatTasteList.format(tastes)}.`,
    envy && `Mon envie est d’évoquer l’univers « ${envy.title} ».`,
    nuance &&
      `Je souhaite une mangue ${nuance.title.toLocaleLowerCase('fr-FR')}.`,
    texture &&
      `La texture souhaitée est ${texture.id === 'onctueux' ? 'onctueuse' : 'ferme'}.`,
    sugar &&
      (sugar.term
        ? `Je souhaite un produit ${sugar.term}.`
        : 'Je souhaite conserver le niveau de sucre habituel.'),
  ]
    .filter(Boolean)
    .join(' ');
}

function startsWithIntroduction(base: string, text: string) {
  return text.startsWith(base.split('. ')[0] + '.');
}

// Une précision s'ajoute au texte généré ; une reformulation le remplace
// uniquement à l'affichage. Les choix structurés restent distincts pour l'API.
export function editPrompt(
  draft: ComposerDraft,
  text: string,
  base = recapPrompt(draft),
) {
  const suffix = text.startsWith(base) ? text.slice(base.length).trim() : '';
  // Un brief complet collé sous celui qui était déjà affiché le remplace,
  // au lieu de devenir un deuxième paragraphe identique.
  if (
    startsWithIntroduction(base, suffix) &&
    suffix.includes('Je recherche un arôme')
  )
    text = suffix;
  const append = text.startsWith(base);
  return {
    desc: (append ? text.slice(base.length) : text).trim(),
    promptEdit: {
      base,
      text,
      mode: append ? ('append' as const) : ('rewrite' as const),
    },
  };
}

export function displayPrompt(draft: ComposerDraft, base = recapPrompt(draft)) {
  const edited = draft.promptEdit;
  const desc = draft.desc.trim();
  if (edited?.mode === 'rewrite')
    return edited.text.trim() === desc ? edited.text : desc;
  if (
    edited?.base === base &&
    editPrompt(draft, edited.text, base).desc === desc
  )
    return edited.text;
  return [base, desc].filter(Boolean).join('\n\n');
}

export function adjustPrompt(
  draft: ComposerDraft,
  extra: string,
): ComposerDraft {
  const base = recapPrompt(draft);
  const text = extra.trim();
  // Un utilisateur peut coller une description complète dans « Ajuster ».
  // Dans ce cas, ne pas concaténer une deuxième fois le même brief.
  if (startsWithIntroduction(base, text))
    return { ...draft, ...editPrompt(draft, text, base) };

  const desc = [draft.desc.trim(), text].filter(Boolean).join(' ');
  const next =
    draft.promptEdit?.mode === 'rewrite'
      ? desc
      : [base, desc].filter(Boolean).join('\n\n');
  return { ...draft, ...editPrompt(draft, next, base) };
}
