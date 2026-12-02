export type CompositionStep =
  'produit' | 'envie' | 'gout' | 'nuance' | 'precisions' | 'recap';

export type RecapField =
  'produit' | 'envie' | 'gout' | 'nuance' | 'texture' | 'sucre';

export type OutcomeStep =
  | 'choisir'
  | 'ajuster'
  | 'sans-resultat'
  | 'projet'
  | 'coordonnees'
  | 'confirmation';

export type ComposerStep =
  'accueil' | 'chargement' | CompositionStep | OutcomeStep;

export type ComposerDraft = {
  product: string;
  envie: string | null;
  fruits: string[];
  tastes: string;
  q1: 'mure' | 'acidulee' | 'exotique' | 'nsp' | null;
  q2: 'onctueux' | 'ferme' | null;
  sugar: 'classique' | 'peu' | 'sans' | null;
  desc: string;
  promptEdit?: { base: string; text: string; mode: 'append' | 'rewrite' };
};

export type ComposerProject = {
  stage: string;
  volume: string;
  budget: string;
};

export type ComposerContact = {
  name: string;
  company: string;
  email: string;
  phone: string;
};
