import { useEffect, useRef, useState } from 'react';
import type { ComposerStep } from './composer-types.ts';

const frameDirectory = '/assets/composer/yogurt/';
const frameCount = 240;
const sourceFps = 24;
const entryDelay = 520;
const shortestTransition = 0.35;
const width = 500;
const height = 551;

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
  image: HTMLImageElement;
  ready: boolean;
  decoded: Promise<boolean>;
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

    let current = true;
    let animation = 0;
    let previousTime = 0;
    const frames = buffer.current;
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
      const image = new Image();
      image.src = frameUrl(index);
      const frame: Frame = {
        image,
        ready: false,
        decoded: image.decode().then(
          () => (frame.ready = true),
          () => false,
        ),
      };
      frames.set(index, frame);
      return frame;
    }

    function paint(index: number, frame: Frame) {
      if (!current || !node || !context || node.dataset.drawn === String(index))
        return;
      context.clearRect(0, 0, width, height);
      context.drawImage(frame.image, 0, 0, width, height);
      node.dataset.drawn = String(index);
    }

    function prepare(index: number) {
      // Garde un petit voisinage décodé pour l'aller et le retour, au lieu
      // de décoder toute la vidéo dès l'entrée sur le parcours.
      for (const cachedIndex of frames.keys()) {
        if (cachedIndex !== target && Math.abs(cachedIndex - index) > 16)
          frames.delete(cachedIndex);
      }
      for (let offset = -5; offset <= 12; offset++) {
        const neighbor = index + direction * offset;
        if (neighbor >= 0 && neighbor < frameCount) load(neighbor);
      }
    }

    function play(time: number) {
      if (time >= (holdUntil.current ?? 0)) {
        const elapsed = previousTime ? Math.min(64, time - previousTime) : 16.7;
        previousTime = time;
        const advance = (speed * elapsed) / 1000;
        const remaining = Math.abs(target - position.current);
        position.current =
          remaining <= advance
            ? target
            : position.current + direction * advance;
      }

      const index = Math.round(position.current);
      const frame = load(index);
      if (frame.ready) paint(index, frame);
      prepare(index);
      if (position.current !== target) {
        animation = requestAnimationFrame(play);
      } else if (!frame.ready) {
        void frame.decoded.then((ready) => {
          if (ready) paint(index, frame);
        });
      }
    }

    load(Math.round(position.current));
    load(target);
    prepare(Math.round(position.current));
    animation = requestAnimationFrame(play);
    return () => {
      current = false;
      cancelAnimationFrame(animation);
    };
  }, [firstFrame, still, target]);

  const poster = still ? target : firstFrame;
  return (
    <div className="composer-yogurt-base">
      {!still && <canvas ref={canvas} width={width} height={height} />}
      <img src={frameUrl(poster)} alt="" width={width} height={height} />
    </div>
  );
}
