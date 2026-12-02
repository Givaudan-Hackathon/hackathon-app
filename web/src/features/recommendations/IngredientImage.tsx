import { useState } from 'react';

const ingredientVisuals = {
  lemon: {
    src: new URL('../../assets/citron.png', import.meta.url).href,
    alt: 'Citron jaune et son zeste',
  },
  lime: {
    src: new URL('../../assets/citron-vert.png', import.meta.url).href,
    alt: 'Citron vert fraîchement coupé',
  },
  grapefruit: {
    src: new URL('../../assets/pamplemousse.png', import.meta.url).href,
    alt: 'Pamplemousse rose coupé en deux',
  },
  vanilla: {
    src: new URL('../../assets/vanille.png', import.meta.url).href,
    alt: 'Gousses et fleur de vanille',
  },
  strawberry: {
    src: new URL('../../assets/fraise.png', import.meta.url).href,
    alt: 'Fraises mûres et leurs feuilles',
  },
};
export type IngredientKey = keyof typeof ingredientVisuals;

const visuals = new Map<string, { src: string; alt: string }>(
  Object.entries(ingredientVisuals),
);

visuals.set('menthe', {
  src: '/assets/composer/sprites/s-menthe.png',
  alt: 'Feuilles de menthe',
});

const ingredientPngs = import.meta.glob<string>('../../assets/*.png', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});
for (const [path, src] of Object.entries(ingredientPngs)) {
  const name = path.slice('../../assets/'.length, -'.png'.length);
  visuals.set(name, { src, alt: name.replaceAll('-', ' ') });
}

const byCode = new Map(
  Object.entries({
    'DEMO-001': 'lemon',
    'DEMO-002': 'lemon',
    'DEMO-003': 'lime',
    'DEMO-004': 'lime',
    'DEMO-008': 'grapefruit',
    'DEMO-007': 'grapefruit',
    'DEMO-013': 'vanilla',
    'DEMO-014': 'vanilla',
    'DEMO-024': 'strawberry',
    'DEMO-023': 'strawberry',
  }),
);
const byOption = new Map(
  Object.entries({
    'citron-vert': 'lime',
    'citron-vert+citron': 'lemon',
    'citron-vert+pamplemousse': 'grapefruit',
    citron: 'lemon',
    'citron-jaune': 'lemon',
    pamplemousse: 'grapefruit',
    vanille: 'vanilla',
    fraise: 'strawberry',
    cranberry: 'canneberge',
    cranberries: 'canneberge',
  }),
);

export function resolveIngredient(id: string, codes: string[]): string | null {
  const key = id
    .split('+')
    .map((arome) =>
      arome
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/\s+/g, '-'),
    )
    .join('+');
  const localKey = key === 'citron-jaune' ? 'citron' : key;
  const [firstArome] = localKey.split('+', 1);
  return (
    [
      localKey,
      byOption.get(key),
      firstArome,
      ...codes.map((code) => byCode.get(code)),
    ].find((candidate) => candidate !== undefined && visuals.has(candidate)) ??
    null
  );
}
export function IngredientImage({
  ingredient,
  source,
  label,
  className = '',
  decorative = false,
  eager = false,
  hideMissing = false,
}: {
  ingredient: string | null;
  source?: string | null;
  label?: string;
  className?: string;
  decorative?: boolean;
  eager?: boolean;
  hideMissing?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const visual = ingredient ? visuals.get(ingredient) : null;
  let imageSource = visual?.src ?? null;
  if (source) {
    try {
      const url = new URL(source, window.location.origin);
      if (['http:', 'https:'].includes(url.protocol)) imageSource = url.href;
    } catch {
      /* Le visuel local ou neutre reste disponible. */
    }
  }
  if (!imageSource || failedSource === imageSource) {
    if (hideMissing) return null;
    return (
      <div
        className={`ingredient-fallback ${className}`}
        role={decorative ? undefined : 'img'}
        aria-label={
          decorative
            ? undefined
            : (label ?? visual?.alt ?? 'Illustration d’arôme indisponible')
        }
      >
        <span aria-hidden="true">✳</span>
      </div>
    );
  }
  return (
    <img
      src={imageSource}
      alt={decorative ? '' : (label ?? visual?.alt ?? 'Illustration d’arôme')}
      width={800}
      height={800}
      loading={eager ? 'eager' : 'lazy'}
      className={className}
      onError={() => setFailedSource(imageSource)}
    />
  );
}
