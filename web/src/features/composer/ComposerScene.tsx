import {
  type CSSProperties,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  IngredientImage,
  resolveIngredient,
} from '../recommendations/IngredientImage.tsx';
import {
  ComposerYogurtSequence,
  filledYogurt,
  preloadYogurtSequence,
  yogurtFrameFor,
} from './ComposerYogurtSequence.tsx';
import { createFrameSource } from './composer-frame-source.ts';
import { useProductTurntable } from './ComposerProductTurntable.tsx';
import { fruitLabel, productLabel } from './catalog.ts';
import type { ComposerStep } from './composer-types.ts';
import './composer-scene.css';

const mediaRoot = '/assets/composer';
const homeStart = mediaRoot + '/home/debut-hd.webp';
const homeEnd = mediaRoot + '/home/fin-hd.webp';

const homeFrames = [
  { sourceFrame: 0, url: homeStart },
  // Les 120 images d'origine (12 i/s) ; les images de raccord déjà
  // recalées à partir de f100 restent inchangées.
  ...Array.from({ length: 118 }, (_, i) => i + 2).map((number) => ({
    sourceFrame: (number - 1) * 2,
    url: mediaRoot + '/home/f' + String(number).padStart(3, '0') + '.webp',
  })),
  { sourceFrame: 239, url: homeEnd },
];
const homeSource = createFrameSource((index) => homeFrames[index].url);
const homeWarmOrder = [
  ...new Set([
    0,
    homeFrames.length - 1,
    ...homeFrames.flatMap((_, index) => (index % 8 === 0 ? [index] : [])),
    ...homeFrames.map((_, index) => index),
  ]),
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
      return startFrame + ratio * (endFrame - startFrame);
    }
  }
  return homeTimeline[homeTimeline.length - 1][1];
}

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
const maxSceneIngredients = 6;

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
  frames: readonly { url: string }[];
  frame: number;
  poster: string;
  width: number;
  height: number;
  className: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const knownImages = useRef(
    new Map<number, { image?: HTMLImageElement; ready: Promise<void> }>(),
  );

  useEffect(() => homeSource.preload(homeWarmOrder), []);

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;

    let current = true;
    const cache = knownImages.current;

    function load(index: number) {
      if (!frames[index]) return;
      const cached = cache.get(index);
      if (cached) return cached.ready;
      const entry: {
        image?: HTMLImageElement;
        ready: Promise<void>;
      } = { ready: Promise.resolve() };
      entry.ready = homeSource.decode(index).then((image) => {
        entry.image = image;
      });
      cache.set(index, entry);
      return entry.ready;
    }

    function paint() {
      if (!current || !node || !context) return;
      let best: { index: number; image: HTMLImageElement } | undefined;
      for (const [index, entry] of cache) {
        if (
          entry.image &&
          (!best || Math.abs(index - frame) < Math.abs(best.index - frame))
        ) {
          best = { index, image: entry.image };
        }
      }
      if (!best) return;
      const shown = node.dataset.drawn;
      if (
        shown !== undefined &&
        Math.abs(Number(shown) - frame) <= Math.abs(best.index - frame)
      )
        return;
      context.imageSmoothingQuality = 'high';
      context.drawImage(best.image, 0, 0, width, height);
      node.dataset.drawn = String(best.index);
    }

    for (const cachedIndex of cache.keys()) {
      if (Math.abs(cachedIndex - frame) > 8) cache.delete(cachedIndex);
    }

    // Toujours dessiner la meilleure image déjà décodée du voisinage,
    // sans attendre uniquement l'index exact pendant un défilement rapide.
    for (const offset of [0, 1, -1, 2, -2, 3, -3, 4, -4])
      void load(frame + offset)?.then(paint);
    paint();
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
  const position = homeFrameAt(fraction);
  const frame = homeFrames.findLastIndex(({ sourceFrame }, index) => {
    const previous = homeFrames[index - 1]?.sourceFrame ?? sourceFrame;
    return position >= (previous + sourceFrame) / 2;
  });
  const colorProgress = position / homeTimeline[homeTimeline.length - 1][1];
  const color =
    'rgb(' +
    Math.round(237 + colorProgress * 4) +
    ', ' +
    Math.round(121 + colorProgress * 10) +
    ', ' +
    Math.round(43 + colorProgress * 14) +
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

function SceneIngredient({
  fruit,
  className = '',
  style,
}: {
  fruit: string;
  className?: string;
  style?: CSSProperties;
}) {
  const sprite = ingredientSprites.get(fruit);
  const ingredient = resolveIngredient(fruit, []);
  if (!sprite && !ingredient) return null;
  return (
    <span
      className={'composer-scene-ingredient ' + className}
      data-fruit={fruit}
      style={style}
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
        <IngredientImage ingredient={ingredient} decorative eager hideMissing />
      )}
    </span>
  );
}

function SceneIngredientSide({
  fruits,
  side,
}: {
  fruits: readonly string[];
  side: 'left' | 'right';
}) {
  const offset = side === 'left' ? 0 : 1;
  const items = fruits.filter((_, index) => index % 2 === offset);
  return (
    <div
      className={'composer-scene-side composer-scene-side--' + side}
      style={
        { '--ingredient-rows': Math.max(1, items.length) } as CSSProperties
      }
    >
      {items.map((fruit, index) => (
        <SceneIngredient
          key={fruit}
          fruit={fruit}
          style={
            {
              '--ingredient-delay': (index * 2 + offset) * -0.75 + 's',
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

type SceneProps = {
  product: string;
  fruits: string[];
  envie?: string | null;
  step?: ComposerStep;
  q1?: string | null;
  q2?: string | null;
  sugar?: string | null;
  mode?: 'compose' | 'recap' | 'loading' | 'summary';
  word?: string;
};

const nuances = new Map([
  ['mure', 'Juteuse'],
  ['acidulee', 'Acidulée'],
  ['exotique', 'Florale'],
]);

const textures = new Map([
  ['onctueux', 'Onctueux'],
  ['ferme', 'Ferme'],
]);

export function ComposerScene({
  product,
  fruits,
  envie,
  step,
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
  const hasYogurt = !summary && productKey === 'yaourt';
  const animated =
    hasYogurt &&
    q2 !== 'ferme' &&
    (!envie || envie === 'exotique') &&
    keys.every((fruit) => yogurtFruitMotion.has(fruit));
  const yogurtTarget = animated
    ? yogurtFrameFor(step, keys, envie, q1, q2, sugar)
    : undefined;
  const yogurtStart =
    animated && mode === 'loading'
      ? yogurtFrameFor('recap', keys, envie, q1, q2, sugar)
      : animated && !envie && (step === 'produit' || step === 'envie')
        ? 0
        : undefined;
  const visualKeys = keys.filter(
    (fruit) =>
      ingredientSprites.has(fruit) || resolveIngredient(fruit, []) !== null,
  );
  const arrangedIngredients = visualKeys.slice(0, maxSceneIngredients);
  const [first, ...others] = summary ? visualKeys : [];
  const productName = product ? productLabel(product) : '';
  const fallbackWord =
    textures.get(q2 ?? '') ??
    nuances.get(q1 ?? '') ??
    (keys[0] ? fruitLabel(keys[0]) : productName);
  const stageWord =
    !summary &&
    step !== 'projet' &&
    step !== 'confirmation' &&
    (word ?? fallbackWord);
  const label = [
    summary ? 'Composition' : productName || 'Votre produit',
    ...keys.map(fruitLabel),
  ].join(' · ');
  const className = 'composer-scene composer-scene--' + mode;
  const still = useReducedMotion();
  const warmSequence =
    !still && mode === 'compose'
      ? step === 'produit'
        ? 'entry'
        : animated
          ? 'all'
          : null
      : null;
  useEffect(
    () =>
      warmSequence
        ? preloadYogurtSequence(warmSequence === 'entry')
        : undefined,
    [warmSequence],
  );
  // L'ananas est traité comme les autres ingrédients sans animation vidéo.
  const passionAside =
    animated &&
    keys.includes('fruit-de-la-passion') &&
    !keys.includes('mangue');
  const sides = animated ? [] : arrangedIngredients;
  const turn = useProductTurntable(
    summary || mode === 'loading' ? undefined : silhouette,
    still,
  );
  const focus = useRef<HTMLDivElement>(null);
  const previous = useRef({ step, silhouette });

  useEffect(() => {
    const last = previous.current;
    previous.current = { step, silhouette };
    const scene = focus.current;
    if (!scene || still) return;

    const animations: Animation[] = [];
    const direction =
      Number(
        getComputedStyle(scene).getPropertyValue('--composer-direction').trim(),
      ) || 1;
    if (step === last.step || !last.step || mode === 'loading') return;

    let stopTurn: (() => void) | undefined;
    if (!animated && silhouette && silhouette === last.silhouette) {
      const canvas = scene.querySelector<HTMLCanvasElement>(
        '.composer-product-turntable',
      );
      if (canvas) stopTurn = turn(canvas, direction < 0 ? -1 : 1);
    }

    scene
      .querySelectorAll(
        '.composer-scene-ingredients .composer-scene-ingredient',
      )
      .forEach((ingredient, i) => {
        animations.push(
          ingredient.animate(
            [
              {
                transform: 'translateY(12%)',
                opacity: 0.15,
                filter: 'blur(6px)',
              },
              { transform: 'none', opacity: 1, filter: 'none' },
            ],
            {
              duration: 620,
              delay: 60 + i * 55,
              easing: 'cubic-bezier(.16, 1, .3, 1)',
              fill: 'backwards',
            },
          ),
        );
      });
    return () => {
      stopTurn?.();
      animations.forEach((effect) => effect.cancel());
    };
  }, [animated, mode, silhouette, step, still, turn]);

  if (
    summary &&
    keys.length === 2 &&
    keys.includes('mangue') &&
    keys.includes('fruit-de-la-passion')
  ) {
    return (
      <div
        className={className}
        data-scene-mode="static"
        data-composition-art="mangue-passion"
        role="img"
        aria-label={label}
      >
        <img
          className="composer-scene-photo composer-scene-combined"
          src={mediaRoot + '/stills/11-mangue-passion.jpg'}
          alt=""
          width={1024}
          height={1024}
          decoding="async"
        />
      </div>
    );
  }

  if (summary) {
    return (
      <div
        className={className}
        data-scene-mode="static"
        role="img"
        aria-label={label}
      >
        <div
          className="composer-scene-static-layout"
          data-composition-count={visualKeys.length}
        >
          <SceneIngredientSide fruits={others} side="left" />
          <div className="composer-scene-center">
            {first && (
              <SceneIngredient
                fruit={first}
                className="composer-scene-main-ingredient"
              />
            )}
          </div>
          <SceneIngredientSide fruits={others} side="right" />
        </div>
      </div>
    );
  }

  if (!silhouette && productKey) {
    return (
      <div
        className={className}
        data-scene-mode="static"
        role="img"
        aria-label={label}
      >
        <div className="composer-scene-no-product">
          <p className="composer-scene-product-title">{productName}</p>
          <div className="composer-scene-no-product-ingredients">
            {arrangedIngredients.map((fruit) => (
              <SceneIngredient key={fruit} fruit={fruit} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={className}
      data-scene-mode={animated ? 'animated' : 'static'}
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
                94 / (Math.max(4, Array.from(stageWord).length) * 0.56) + 'vw',
            } as CSSProperties
          }
        >
          {stageWord}
        </span>
      )}
      <div ref={focus} className="composer-scene-focus" aria-hidden="true">
        {silhouette && (
          <span
            className="composer-scene-shadow"
            data-yogurt={productKey === 'yaourt' || undefined}
          />
        )}
        {hasYogurt && (animated || q2 !== 'ferme') ? (
          <div
            className="composer-scene-product composer-yogurt"
            data-form={q2 === 'ferme' ? 'ferme' : 'onctueux'}
          >
            <div className="composer-yogurt-art">
              {yogurtTarget !== undefined ? (
                <ComposerYogurtSequence
                  target={yogurtTarget}
                  from={yogurtStart}
                  still={still}
                />
              ) : (
                <img
                  className="composer-yogurt-base"
                  src={filledYogurt}
                  alt=""
                  width={500}
                  height={551}
                />
              )}
              {!animated && !still && (
                <canvas
                  className="composer-product-turntable"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        ) : silhouette ? (
          <div
            key={silhouette}
            className="composer-scene-product"
            data-form={silhouette === 'pot-ferme' ? 'ferme' : silhouette}
          >
            <img src={spriteUrl(silhouette)} alt="" width={480} height={550} />
            {!still && (
              <canvas
                className="composer-product-turntable"
                aria-hidden="true"
              />
            )}
          </div>
        ) : (
          <span className="composer-scene-placeholder">
            {productName || 'Votre produit prendra forme ici'}
          </span>
        )}
        {passionAside && (
          <div className="composer-yogurt-passion-aside">
            <SceneIngredient fruit="fruit-de-la-passion" />
          </div>
        )}
        {sides.length > 0 && (
          <div className="composer-scene-ingredients">
            <SceneIngredientSide fruits={sides} side="left" />
            <SceneIngredientSide fruits={sides} side="right" />
          </div>
        )}
      </div>
    </div>
  );
}
