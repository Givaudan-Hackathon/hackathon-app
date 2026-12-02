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
const initialDecodedFrames = 12;
const minimumEntryFrames = 24;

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

// Arrêts 2×, alignés sur le même cadre que la séquence. Le pot garni utilise
// la photographie source ; aux autres repères, le contenu est celui de la
// prise vidéo et la partie inférieure est issue de la même photo HD.
const restingStills = new Map<number, string>([
  [marks.yogurt, 'rest-063.webp'],
  [marks.coconut, 'rest-089.webp'],
  [marks.mango, 'rest-095.webp'],
  [marks.passion, 'rest-125.webp'],
  [marks.coulis, 'rest-161.webp'],
  [marks.vanilla, 'rest-garni.webp'],
  [marks.aroma, 'rest-garni.webp'],
]);
const restUrl = (frame: number) => {
  const filename = restingStills.get(frame);
  return filename ? frameDirectory + filename : undefined;
};

export const filledYogurt = frameDirectory + 'rest-063.webp';

const frameSource = createFrameSource(frameUrl);
// La première prise doit être disponible avant les repères et les
// chutes suivantes : ne pas consommer le débit pour des images éloignées.
const entryFrames = Array.from(
  { length: marks.yogurt + 1 },
  (_, index) => index,
);
const warmOrder = [
  ...new Set([
    ...entryFrames,
    ...Object.values(marks),
    ...Array.from({ length: frameCount }, (_, index) => index),
  ]),
];

export function preloadYogurtSequence(entryOnly = false) {
  return frameSource.preload(entryOnly ? entryFrames : warmOrder);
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
  // La prise contient d'abord la mangue, puis la passion. Une passion seule
  // reste illustrée à côté du pot : ne pas afficher la mangue par erreur.
  if (!mango && fruits.includes('fruit-de-la-passion')) return marks.yogurt;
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
  const [settled, setSettled] = useState<number | null>(null);
  const [loadedStill, setLoadedStill] = useState<string | null>(null);
  const stillUrl = restUrl(target);
  // Invalider au changement de repère, même si l'utilisateur revient
  // immédiatement à l'arrêt précédent pendant un rembobinage.
  if (settled !== null && settled !== target) setSettled(null);
  if (loadedStill !== null && loadedStill !== stillUrl) setLoadedStill(null);
  const showStill = Boolean(
    stillUrl && loadedStill === stillUrl && (still || settled === target),
  );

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
    const entering =
      firstFrame === marks.empty &&
      start === marks.empty &&
      target >= marks.yogurt;
    let entryStarted = !entering;
    const entryPreparedAt = performance.now();
    const bufferedEntryFrames = () => {
      let count = 0;
      while (count < entryFrames.length && frameSource.hasFetched(count))
        count++;
      return count;
    };
    const initiallyBuffered = entering ? bufferedEntryFrames() : 0;

    function entryBufferReady(time: number) {
      // Décoder les premières images dès maintenant ; les suivantes restent
      // compressées dans le cache, pour limiter la mémoire du navigateur.
      for (let index = 0; index < initialDecodedFrames; index++) {
        const frame = frames.get(index);
        if (!frame || frame.status === 'loading') return false;
      }
      const buffered = bufferedEntryFrames();
      if (buffered === entryFrames.length) return true;
      if (buffered < minimumEntryFrames) return false;
      const elapsed = Math.max(0.2, (time - entryPreparedAt) / 1000);
      const downloadedPerSecond = (buffered - initiallyBuffered) / elapsed;
      if (downloadedPerSecond <= 0) return false;
      const remainingDownload =
        (entryFrames.length - buffered) / downloadedPerSecond;
      // Démarrer quand le téléchargement restant peut se terminer avant
      // la fin de la prise, avec une marge pour la latence et le décodage.
      return remainingDownload <= (marks.yogurt / speed) * 0.7;
    }

    function warmNextGesture() {
      for (let offset = 1; offset <= nextGestureFrames; offset++) {
        const next = target + direction * offset;
        if (next >= 0 && next < frameCount) load(next);
      }
    }
    if (!entering) warmNextGesture();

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
      prepare(Math.round(position.current));
      const held = time < (holdUntil.current ?? 0);
      if (!entryStarted && !held && entryBufferReady(time)) {
        entryStarted = true;
        warmNextGesture();
      }
      if (entryStarted && !held) {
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
      const painted = paintThrough(index);
      position.current = painted ? next : (displayed ?? start);
      // Si une image manque définitivement, préserver la dernière image
      // valide ; une erreur réseau ne doit pas laisser une boucle active.
      if (
        position.current !== target ||
        (!painted && targetFrame.status === 'loading')
      ) {
        animation = requestAnimationFrame(play);
      } else if (displayed === target) {
        // Le canvas reste visible tant que le visuel HD n'est pas chargé.
        // Un seul changement React par arrêt, jamais à chaque image.
        setSettled(target);
      }
    }

    prepare(start);
    animation = requestAnimationFrame(play);
    return () => cancelAnimationFrame(animation);
  }, [firstFrame, still, target]);

  const poster = still ? target : firstFrame;
  return (
    <div
      className="composer-yogurt-base"
      data-still-frame={showStill ? target : undefined}
    >
      {!still && <canvas ref={canvas} width={width} height={height} />}
      <img
        className="composer-yogurt-poster"
        src={frameUrl(poster)}
        alt=""
        width={width}
        height={height}
      />
      {stillUrl && (
        <img
          key={stillUrl}
          className="composer-yogurt-still"
          src={stillUrl}
          alt=""
          width={width * 2}
          height={height * 2}
          decoding="async"
          onLoad={() => setLoadedStill(stillUrl)}
        />
      )}
    </div>
  );
}
