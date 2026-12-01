import {
  type CSSProperties,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  IngredientImage,
  resolveIngredient,
} from '../recommendations/IngredientImage.tsx';
import { fruitLabel, productLabel } from './catalog.ts';
import './composer-scene.css';

const mediaRoot = '/assets/composer';
const homeStart = mediaRoot + '/home/debut-hd.webp';
const homeEnd = mediaRoot + '/home/fin-hd.webp';

const framesFor = (folder: string, prefix: string, numbers: number[]) =>
  numbers.map(
    (n) =>
      mediaRoot +
      '/' +
      folder +
      '/' +
      prefix +
      String(n).padStart(3, '0') +
      '.webp',
  );

const homeFrames = [
  homeStart,
  ...framesFor(
    'home',
    'f',
    Array.from({ length: 59 }, (_, i) => 2 * i + 3),
  ),
  homeEnd,
];
const homeTimeline = [
  [0, 0],
  [0.12, 6],
  [0.3, 46],
  [0.5, 110],
  [0.66, 146],
  [0.84, 206],
  [1, 239],
] as const;

function homeFrameAt(progress: number) {
  for (let i = 1; i < homeTimeline.length; i++) {
    const [end, endFrame] = homeTimeline[i];
    if (progress <= end) {
      const [start, startFrame] = homeTimeline[i - 1];
      const ratio = (progress - start) / (end - start);
      // Images du prototype à 24 i/s, export Vite à une image sur quatre.
      return (startFrame + ratio * (endFrame - startFrame)) / 4;
    }
  }
  return homeFrames.length - 1;
}

// La prise suivante ajoute de la noix de coco. Seul le versement du yaourt
// est compatible avec toutes les variantes de cette composition.
const yogurtFrames = framesFor('yogurt', 'p', [
  ...Array.from({ length: 21 }, (_, i) => 3 * i + 1),
  63,
]);
const filledYogurt = yogurtFrames[yogurtFrames.length - 1];

const productImages = new Map([
  ['yaourt', 'pot-onctueux'],
  ['yaourt-boire', 'bouteille'],
  ['creme', 'creme'],
  ['glace', 'glace'],
  ['soda', 'canette'],
  ['the', 'the'],
  ['eau', 'eau'],
  ['sirop', 'sirop'],
  ['vegetale', 'brique'],
]);

const ingredientSprites = new Map([
  ['ananas', 'ananas'],
  ['citron-vert', 'citron-vert'],
  ['coco', 'coco'],
  ['fruit-de-la-passion', 'passion'],
  ['mangue', 'mangue'],
  ['menthe', 'menthe'],
]);

const yogurtFruitMotion = new Set(['mangue', 'fruit-de-la-passion']);

function slug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, '-');
}

const spriteUrl = (sprite: string) =>
  mediaRoot + '/sprites/s-' + sprite + '.png';

function reducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function subscribeMotion(listener: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  preference.addEventListener('change', listener);
  return () => preference.removeEventListener('change', listener);
}

function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, reducedMotion, () => false);
}

function FrameSurface({
  frames,
  frame,
  poster,
  width,
  height,
  className,
}: {
  frames: readonly string[];
  frame: number;
  poster: string;
  width: number;
  height: number;
  className: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const knownImages = useRef(
    new Map<number, Promise<HTMLImageElement | undefined>>(),
  );

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;

    let current = true;
    const cache = knownImages.current;

    function load(index: number) {
      const url = frames[index];
      if (!url) return;
      const cached = cache.get(index);
      if (cached) return cached;
      const img = new Image();
      img.src = url;
      const request = img.decode().then(
        () => img,
        () => undefined,
      );
      cache.set(index, request);
      return request;
    }

    const index = Math.floor(frame);
    const next = Math.min(index + 1, frames.length - 1);
    const opacity = frame - index;

    for (const cachedIndex of cache.keys()) {
      if (Math.abs(cachedIndex - index) > 5) cache.delete(cachedIndex);
    }

    function paint(image: HTMLImageElement, following?: HTMLImageElement) {
      if (!current || !node || !context) return;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      if (following) {
        context.globalAlpha = opacity;
        context.drawImage(following, 0, 0, width, height);
        context.globalAlpha = 1;
      }
      node.dataset.drawn = String(index);
    }

    const following = opacity > 0 && next !== index ? load(next) : undefined;
    void load(index)?.then((image) => {
      if (!image) return;
      paint(image);
      void following?.then((img) => {
        if (img) paint(image, img);
      });
    });

    for (const offset of [1, -1, 2]) load(index + offset);
    return () => {
      current = false;
    };
  }, [frame, frames, height, width]);

  return (
    <div className={className} aria-hidden="true">
      <canvas ref={canvas} width={width} height={height} />
      <img src={poster} alt="" width={width} height={height} decoding="async" />
    </div>
  );
}

export function HomeVisual({
  progress = 0,
  className = '',
}: {
  progress?: number;
  className?: string;
}) {
  const still = useReducedMotion();
  const fraction = Math.max(0, Math.min(1, progress));
  const frame = fraction === 1 ? homeFrames.length - 1 : homeFrameAt(fraction);
  const position = frame / (homeFrames.length - 1);
  const color =
    'rgb(' +
    Math.round(237 + position * 4) +
    ', ' +
    Math.round(121 + position * 10) +
    ', ' +
    Math.round(43 + position * 14) +
    ')';

  return (
    <div
      className={['composer-home-visual', className].filter(Boolean).join(' ')}
      style={{ '--composer-home-color': color } as CSSProperties}
      aria-hidden="true"
    >
      {still ? (
        <img
          src={homeEnd}
          alt=""
          width={1280}
          height={720}
          className="composer-home-frame"
        />
      ) : (
        <FrameSurface
          frames={homeFrames}
          frame={frame}
          poster={homeStart}
          width={1280}
          height={720}
          className="composer-home-frame"
        />
      )}
    </div>
  );
}

function YogurtPour({ animate }: { animate: boolean }) {
  const still = useReducedMotion();
  const [play] = useState(animate);
  const last = yogurtFrames.length - 1;
  const [frame, setFrame] = useState(() => (play ? 0 : last));

  useEffect(() => {
    if (!play || !animate || still) return;
    let animation = 0;
    let start: number | undefined;
    let painted = 0;
    function tick(now: number) {
      start ??= now;
      const next = Math.min(last, Math.floor((now - start) / 36));
      if (next !== painted) {
        painted = next;
        setFrame(next);
      }
      if (next < last) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [animate, last, play, still]);

  return still || !play || !animate ? (
    <img
      className="composer-yogurt-base"
      src={filledYogurt}
      alt=""
      width={500}
      height={551}
    />
  ) : (
    <FrameSurface
      frames={yogurtFrames}
      frame={frame}
      poster={yogurtFrames[0]}
      width={500}
      height={551}
      className="composer-yogurt-base"
    />
  );
}

function SceneIngredient({
  fruit,
  className = '',
}: {
  fruit: string;
  className?: string;
}) {
  const sprite = ingredientSprites.get(fruit);
  return (
    <span
      className={'composer-scene-ingredient ' + className}
      data-fruit={fruit}
    >
      {sprite ? (
        <img
          src={spriteUrl(sprite)}
          alt=""
          width={340}
          height={340}
          decoding="async"
        />
      ) : (
        <IngredientImage
          ingredient={resolveIngredient(fruit, [])}
          decorative
          eager
        />
      )}
    </span>
  );
}

type SceneProps = {
  product: string;
  fruits: string[];
  q1?: string | null;
  q2?: string | null;
  sugar?: string | null;
  mode?: 'compose' | 'recap' | 'loading' | 'summary';
  word?: string;
};

const nuances = new Map([
  ['mure', 'Juteuse'],
  ['acidulee', 'Acidulée'],
  ['exotique', 'Exotique'],
]);

const textures = new Map([
  ['onctueux', 'Onctueux'],
  ['ferme', 'Ferme'],
]);

export function ComposerScene({
  product,
  fruits,
  q1,
  q2,
  sugar,
  mode = 'compose',
  word,
}: SceneProps) {
  const keys = [...new Set(fruits.map(slug).filter(Boolean))];
  const productKey = slug(product);
  const summary = mode === 'summary';
  const silhouette =
    productKey === 'yaourt' && q2 === 'ferme'
      ? 'pot-ferme'
      : productImages.get(productKey);
  const hasYogurt = !summary && productKey === 'yaourt' && q2 !== 'ferme';
  const animated =
    hasYogurt && keys.every((fruit) => yogurtFruitMotion.has(fruit));
  const mangoPassionPhoto =
    summary &&
    keys.length === 2 &&
    keys.every((fruit) => yogurtFruitMotion.has(fruit));
  const [first, ...others] = summary ? keys : [];
  const sides = summary ? others : animated ? [] : keys;
  const productName = product ? productLabel(product) : '';
  const fallbackWord =
    textures.get(q2 ?? '') ??
    nuances.get(q1 ?? '') ??
    (keys[0] ? fruitLabel(keys[0]) : productName);
  const stageWord = !summary && (word ?? fallbackWord);
  const label = [
    summary ? 'Composition' : productName || 'Votre produit',
    ...keys.map(fruitLabel),
  ].join(' · ');
  const className = 'composer-scene composer-scene--' + mode;

  if (mangoPassionPhoto) {
    return (
      <div className={className} data-scene-mode="static">
        <img
          className="composer-scene-photo"
          src={mediaRoot + '/stills/11-mangue-passion.jpg'}
          alt="Composition de mangue et fruit de la passion"
          width={1024}
          height={1024}
        />
      </div>
    );
  }

  return (
    <div
      className={className}
      data-scene-mode={animated ? 'animated' : 'static'}
      data-nuance={q1 || undefined}
      data-texture={q2 || undefined}
      data-sugar={sugar || undefined}
      aria-label={label}
      role="img"
    >
      {stageWord && (
        <span
          key={stageWord}
          className="composer-stage-word"
          data-stage-word
          aria-hidden="true"
          style={
            {
              '--composer-word-size':
                94 / (Math.max(4, Array.from(stageWord).length) * 0.55) + 'vw',
            } as CSSProperties
          }
        >
          {stageWord}
        </span>
      )}
      <div className="composer-scene-static-layout">
        <div className="composer-scene-side composer-scene-side--left">
          {sides
            .filter((_, i) => i % 2 === 0)
            .map((fruit) => (
              <SceneIngredient key={fruit} fruit={fruit} />
            ))}
        </div>
        <div className="composer-scene-center">
          {!summary && silhouette && (
            <span className="composer-scene-shadow" aria-hidden="true" />
          )}
          {hasYogurt ? (
            <div className="composer-yogurt">
              <YogurtPour animate={mode === 'compose' && keys.length === 0} />
              {animated &&
                keys.map((fruit) => (
                  <SceneIngredient
                    key={fruit}
                    fruit={fruit}
                    className="composer-yogurt-fruit"
                  />
                ))}
            </div>
          ) : first ? (
            <SceneIngredient
              fruit={first}
              className="composer-scene-main-ingredient"
            />
          ) : !summary && silhouette ? (
            <img
              key={silhouette}
              className="composer-scene-product"
              src={spriteUrl(silhouette)}
              alt=""
              width={480}
              height={550}
            />
          ) : (
            <span className="composer-scene-placeholder">
              {!summary && productName
                ? productName
                : 'Votre produit prendra forme ici'}
            </span>
          )}
        </div>
        <div className="composer-scene-side composer-scene-side--right">
          {sides
            .filter((_, i) => i % 2 === 1)
            .map((fruit) => (
              <SceneIngredient key={fruit} fruit={fruit} />
            ))}
        </div>
      </div>
    </div>
  );
}
