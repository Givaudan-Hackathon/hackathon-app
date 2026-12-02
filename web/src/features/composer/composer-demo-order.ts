const passion = 'fruit-de-la-passion';
const mango = 'mangue';

export function isMangoPassion(fruits: readonly string[]) {
  return (
    fruits.length === 2 && fruits.includes(passion) && fruits.includes(mango)
  );
}

// Le cache a été généré pour un couple ordonné. Même si l'utilisateur
// sélectionne la passion avant la mangue, retrouver l'entrée du manifeste.
// Ne jamais changer l'ordre des demandes directes ni d'autres compositions.
export function cacheRequestFruits(
  fruits: string[],
  recommended?: readonly string[],
) {
  return recommended && isMangoPassion(recommended) && isMangoPassion(fruits)
    ? [...recommended]
    : fruits;
}
