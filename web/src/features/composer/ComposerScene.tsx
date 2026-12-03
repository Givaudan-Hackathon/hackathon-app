import { type CSSProperties, useEffect, useRef } from 'react';
import {
  IngredientImage,
  resolveIngredient,
} from '../recommendations/IngredientImage.tsx';
import {
  ComposerYogurtSequence,
  filledYogurt,
  preloadYogurtSequence,
} from './ComposerYogurtSequence.tsx';
import { useProductTurntable } from './ComposerProductTurntable.tsx';
import { fruitLabel, productLabel } from './catalog.ts';
import type { ComposerStep } from './composer-types.ts';
import './composer-scene.css';
import {
  useComposerMediaTier,
  useComposerReducedMotion,
} from './composer-media.ts';
import { yogurtMarks, yogurtVisualFor } from './composer-yogurt-media.ts';
export { HomeVisual } from './ComposerHomeMedia.tsx';

const mediaRoot = '/assets/composer';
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
    (!envie || envie === 'exotique') &&
    (keys.length === 0 ||
      keys.includes('mangue') ||
      keys.includes('fruit-de-la-passion'));
  const yogurt = animated
    ? yogurtVisualFor(step, keys, q1, q2, sugar, mode === 'loading')
    : undefined;
  const yogurtStart =
    animated && mode === 'loading'
      ? yogurtVisualFor('recap', keys, q1, q2, sugar).target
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
  const still = useComposerReducedMotion();
  const tier = useComposerMediaTier();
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
        ? preloadYogurtSequence(tier, warmSequence === 'entry')
        : undefined,
    [warmSequence, tier],
  );
  // Seuls les fruits visibles dans la prise disparaissent des côtés.
  // Une sélection mixte conserve le pot 4K et les fruits non animés autour.
  const remaining = animated
    ? step === 'produit' || step === 'envie'
      ? []
      : arrangedIngredients.filter(
          (fruit) =>
            !(
              fruit === 'mangue' &&
              yogurt &&
              yogurt.target >= yogurtMarks.mango
            ) &&
            !(
              fruit === 'fruit-de-la-passion' &&
              yogurt &&
              yogurt.target >= yogurtMarks.passion
            ),
        )
    : arrangedIngredients;
  const passionAside =
    animated &&
    remaining.length === 1 &&
    remaining[0] === 'fruit-de-la-passion';
  const sides = passionAside ? [] : remaining;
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
              {yogurt ? (
                <ComposerYogurtSequence
                  key={tier}
                  tier={tier}
                  appearance={yogurt}
                  from={yogurtStart}
                  still={still}
                />
              ) : (
                <img
                  className="composer-yogurt-base"
                  src={filledYogurt}
                  alt=""
                  width={1003}
                  height={1229}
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
