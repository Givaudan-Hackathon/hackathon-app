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
  yogurtFrameFor,
} from './ComposerYogurtSequence.tsx';
import {
  ComposerIngredientClips,
  hasIngredientClip,
} from './ComposerIngredientClips.tsx';
import { useProductTurntable } from './ComposerProductTurntable.tsx';
import { fruitLabel, productLabel } from './catalog.ts';
import type { ComposerStep } from './composer-types.ts';
import './composer-scene.css';

const mediaRoot = '/assets/composer';
const homeStart = mediaRoot + '/home/debut-hd.webp';
const homeEnd = mediaRoot + '/home/fin-hd.webp';

const homeFrames = [
  { sourceFrame: 0, url: homeStart },
  ...[
    ...Array.from({ length: 49 }, (_, i) => 2 * i + 3),
    // Le second plan a été recadré à partir de f100. Toutes ses images
    // conservent la cadence d'origine pendant la chute et le dézoom.
    ...Array.from({ length: 20 }, (_, i) => 100 + i),
  ].map((number) => ({
    sourceFrame: (number - 1) * 2,
    url: mediaRoot + '/home/f' + String(number).padStart(3, '0') + '.webp',
  })),
  { sourceFrame: 239, url: homeEnd },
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
    new Map<number, Promise<HTMLImageElement | undefined>>(),
  );

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;

    let current = true;
    const cache = knownImages.current;

    function load(index: number) {
      const url = frames[index]?.url;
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

    for (const cachedIndex of cache.keys()) {
      if (Math.abs(cachedIndex - frame) > 5) cache.delete(cachedIndex);
    }

    // Le mouvement vient des images successives de la prise originale.
    // Afficher une seule image évite de dédoubler le pot et la goutte.
    void load(frame)?.then((image) => {
      if (!current || !image) return;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);
      node.dataset.drawn = String(frame);
    });

    for (const offset of [1, -1, 2, -2]) load(frame + offset);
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
        <IngredientImage
          ingredient={resolveIngredient(fruit, [])}
          decorative
          eager
        />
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
  ['exotique', 'Exotique'],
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
  const mangoPassionPhoto =
    summary &&
    keys.length === 2 &&
    keys.every((fruit) => yogurtFruitMotion.has(fruit));
  const arrangedIngredients = keys.slice(0, maxSceneIngredients);
  const [first, ...others] = summary ? keys : [];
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
  const still = useReducedMotion();
  const fullSceneAnanas = hasYogurt && q2 !== 'ferme';
  const composedYogurt = fullSceneAnanas && keys.includes('ananas');
  const sides = animated
    ? []
    : arrangedIngredients.filter(
        (fruit) =>
          !(fullSceneAnanas && fruit === 'ananas') &&
          !(silhouette && !still && hasIngredientClip(fruit)),
      );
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
    if (
      !animated &&
      !composedYogurt &&
      silhouette &&
      silhouette === last.silhouette
    ) {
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
  }, [animated, composedYogurt, mode, silhouette, step, still, turn]);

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

  if (summary) {
    return (
      <div
        className={className}
        data-scene-mode="static"
        role="img"
        aria-label={label}
      >
        <div className="composer-scene-static-layout">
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
        <ComposerIngredientClips
          fruits={keys}
          fullSceneAnanas={fullSceneAnanas}
          enabled={
            !still &&
            mode === 'compose' &&
            step === 'gout' &&
            Boolean(silhouette)
          }
        />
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
