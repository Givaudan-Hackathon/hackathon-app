import { useEffect, useRef, useState } from 'react';
import { createFrameSource } from './composer-frame-source.ts';
import type { ComposerStep } from './composer-types.ts';

const frameDirectory = '/assets/composer/yogurt/';
const frameCount = 240;
const sourceFps = 24;
const entryDelay = 520;
const shortestTransition = 0.35;
const width = 500;
const height = 551;
const lookAhead = 18;
const rewindBuffer = 32;
const nextGestureFrames = 5;
const maxPendingFrames = 18;

// Repères, à partir de zéro, de la prise détourée du prototype.
const marks = {
  empty: 0,
  yogurt: 62,
  coconut: 88,
  mango: 94,
  passion: 124,
  coulis: 160,
  vanilla: 196,
  aroma: 239,
} as const;

const frameUrl = (frame: number) =>
  frameDirectory + 'p' + String(frame + 1).padStart(3, '0') + '.webp';

export const filledYogurt = frameUrl(marks.yogurt);

const frameSource = createFrameSource(frameUrl);
const warmOrder = [
  ...new Set([
    ...Object.values(marks),
    ...Array.from({ length: frameCount }, (_, index) => index),
  ]),
];

export function preloadYogurtSequence() {
  return frameSource.preload(warmOrder);
}

const compositionSteps: readonly ComposerStep[] = [
  'produit',
  'envie',
  'gout',
  'nuance',
  'precisions',
  'recap',
];

export function yogurtFrameFor(
  step: ComposerStep | undefined,
  fruits: readonly string[],
  envie: string | null | undefined,
  nuance: string | null | undefined,
  texture: string | null | undefined,
  sugar: string | null | undefined,
) {
  const index = step ? compositionSteps.indexOf(step) : -1;
  const phase = index < 0 ? compositionSteps.length : index;
  const mango = fruits.includes('mangue');
  if (envie !== 'exotique' && phase < 2) return marks.yogurt;
  if (!mango && phase < 3) return marks.coconut;
  if (!fruits.includes('fruit-de-la-passion') && phase < 3) return marks.mango;
  if (!nuance && (mango || phase < 4)) return marks.passion;
  if (!texture && !sugar && phase < 5) return marks.coulis;
  return phase < 6 ? marks.vanilla : marks.aroma;
}

type Frame = {
  image?: HTMLImageElement;
  status: 'loading' | 'ready' | 'failed';
};

export function ComposerYogurtSequence({
  target,
  from,
  still,
}: {
  target: number;
  from?: number;
  still: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const buffer = useRef(new Map<number, Frame>());
  const [firstFrame] = useState(() => (still ? target : (from ?? target)));
  const position = useRef<number>(firstFrame);
  const holdUntil = useRef<number | null>(null);

  useEffect(() => {
    if (still) {
      position.current = target;
      holdUntil.current = 0;
      buffer.current.clear();
      return;
    }
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;

    let animation = 0;
    let previousTime = 0;
    const frames = buffer.current;
    let displayed = node.dataset.drawn ? Number(node.dataset.drawn) : null;
    // Si la précédente transition attendait des images, le nouveau geste
    // repart de l'image visible et ne saute pas à sa position théorique.
    position.current = displayed ?? position.current;
    const direction = target < position.current ? -1 : 1;
    const speed = Math.min(
      sourceFps * (direction > 0 ? 1.15 : 2.3),
      Math.max(Math.abs(target - position.current) / shortestTransition, 1),
    );
    holdUntil.current ??=
      firstFrame === marks.empty ? performance.now() + entryDelay : 0;

    function load(index: number) {
      const cached = frames.get(index);
      if (cached) return cached;
      const frame: Frame = { status: 'loading' };
      frames.set(index, frame);
      void frameSource.decode(index).then((image) => {
        frame.image = image;
        frame.status = image ? 'ready' : 'failed';
      });
      return frame;
    }

    const start = Math.round(position.current);
    let processed = displayed ?? start - direction;
    const targetFrame = load(target);
    load(start);
    // Charge les premières images après le repère pendant le geste actuel.
    // Les requêtes d'une transition longue ne retardent ainsi pas le début
    // de la suivante derrière toute sa file d'images intermédiaires.
    for (let offset = 1; offset <= nextGestureFrames; offset++) {
      const next = target + direction * offset;
      if (next >= 0 && next < frameCount) load(next);
    }

    // Ne jamais sauter une image encore en cours de chargement. Quand le
    // débit est insuffisant, l'horloge attend le tampon plutôt que de
    // téléporter le contenu du pot sur la dernière image disponible.
    function paintThrough(index: number) {
      if (!node || !context) return false;
      let ready: { index: number; image: HTMLImageElement } | undefined;
      let complete = true;
      for (
        let candidate = processed + direction;
        (index - candidate) * direction >= 0;
        candidate += direction
      ) {
        const frame = frames.get(candidate);
        if (!frame || frame.status === 'loading') {
          complete = false;
          break;
        }
        processed = candidate;
        if (frame.image) ready = { index: candidate, image: frame.image };
      }
      if (ready) {
        context.clearRect(0, 0, width, height);
        context.drawImage(ready.image, 0, 0, width, height);
        node.dataset.drawn = String(ready.index);
        displayed = ready.index;
      }
      return complete;
    }

    function prepare(index: number) {
      let pending = 0;
      for (const [cachedIndex, frame] of frames) {
        if (frame.status === 'loading') {
          pending += 1;
          continue;
        }
        const offset = (cachedIndex - index) * direction;
        const nextGesture = (cachedIndex - target) * direction;
        if (
          (offset < -rewindBuffer || offset > lookAhead) &&
          (nextGesture < 0 || nextGesture > nextGestureFrames)
        ) {
          frames.delete(cachedIndex);
        }
      }
      // Évite qu'une file d'images déjà dépassées monopolise le débit
      // pendant le geste actuel et le clic suivant.
      for (
        let offset = 0;
        offset <= lookAhead && pending < maxPendingFrames;
        offset++
      ) {
        const neighbor = index + direction * offset;
        if (neighbor < 0 || neighbor >= frameCount || frames.has(neighbor))
          continue;
        load(neighbor);
        pending += 1;
      }
    }

    function play(time: number) {
      let next = position.current;
      if (time >= (holdUntil.current ?? 0)) {
        const elapsed = previousTime ? Math.min(64, time - previousTime) : 16.7;
        previousTime = time;
        const advance = (speed * elapsed) / 1000;
        const remaining = Math.abs(target - position.current);
        next =
          remaining <= advance
            ? target
            : position.current + direction * advance;
      }
      const index = Math.round(next);
      prepare(Math.round(position.current));
      const painted = paintThrough(index);
      position.current = painted ? next : (displayed ?? start);
      // Si une image manque définitivement, préserver la dernière image
      // valide ; une erreur réseau ne doit pas laisser une boucle active.
      if (
        position.current !== target ||
        (!painted && targetFrame.status === 'loading')
      ) {
        animation = requestAnimationFrame(play);
      }
    }

    prepare(start);
    animation = requestAnimationFrame(play);
    return () => cancelAnimationFrame(animation);
  }, [firstFrame, still, target]);

  const poster = still ? target : firstFrame;
  return (
    <div className="composer-yogurt-base">
      {!still && <canvas ref={canvas} width={width} height={height} />}
      <img src={frameUrl(poster)} alt="" width={width} height={height} />
    </div>
  );
}
