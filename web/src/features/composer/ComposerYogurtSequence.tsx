import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { createFrameSource } from './composer-frame-source.ts';
import {
  yogurtMarks as marks,
  type YogurtAppearance,
} from './composer-yogurt-media.ts';

const frameDirectory = '/assets/composer/yogurt/';
const frameCount = 240;
const sourceFps = 24;
const entryDelay = 520;
const shortestTransition = 0.35;
const lookAhead = 14;
const rewindBuffer = 14;
const nextGestureFrames = 5;
const maxPendingFrames = 14;
const initialDecodedFrames = 12;
const minimumEntryFrames = 24;
type Tier = 'desktop' | 'mobile';
const tiers = {
  desktop: { width: 800, height: 980, dir: frameDirectory },
  mobile: { width: 640, height: 784, dir: frameDirectory + 'mobile/' },
} as const;
const frameName = (frame: number) =>
  'p' + String(frame + 1).padStart(3, '0') + '.webp';
const maskName = (frame: number) =>
  'c' + String(frame + 1).padStart(3, '0') + '.webp';
const maskIndex = (frame: number) =>
  Math.max(137, Math.min(frame, marks.coulis));
const frameSources = {
  desktop: createFrameSource((frame) => tiers.desktop.dir + frameName(frame)),
  mobile: createFrameSource((frame) => tiers.mobile.dir + frameName(frame)),
};
const maskSources = {
  desktop: createFrameSource(
    (frame) => tiers.desktop.dir + 'coulis/' + maskName(frame),
  ),
  mobile: createFrameSource(
    (frame) => tiers.mobile.dir + 'coulis/' + maskName(frame),
  ),
};
const hdDirectory = frameDirectory + 'hd/';
const restUrl = (frame: number) => hdDirectory + frameName(frame);
const firmUrl = hdDirectory + 'pot-ferme-surface.webp';
const hdMask = hdDirectory + 'c177.webp';
const firmSource = createFrameSource(() => firmUrl);
export const filledYogurt = restUrl(marks.yogurt);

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
export function preloadYogurtSequence(tier: Tier, entryOnly = false) {
  return frameSources[tier].preload(entryOnly ? entryFrames : warmOrder);
}

type Frame = {
  image?: HTMLImageElement;
  status: 'loading' | 'ready' | 'failed';
};

export function ComposerYogurtSequence({
  appearance,
  from,
  still,
  tier,
}: {
  appearance: YogurtAppearance;
  from?: number;
  still: boolean;
  tier: Tier;
}) {
  const { target, tint, firm, sugarBlend } = appearance;
  const { width, height, dir } = tiers[tier];
  const frameUrl = (frame: number) => dir + frameName(frame);
  const frameSource = frameSources[tier];
  const maskSource = maskSources[tier];
  const canvas = useRef<HTMLCanvasElement>(null);
  const masks = useRef(new Map<number, Frame>());
  const firmImage = useRef<HTMLImageElement | undefined>(undefined);

  const buffer = useRef(new Map<number, Frame>());
  const [firstFrame] = useState(() => (still ? target : (from ?? target)));
  const position = useRef<number>(firstFrame);
  const holdUntil = useRef<number | null>(null);
  const [settled, setSettled] = useState<number | null>(null);
  const [loadedStill, setLoadedStill] = useState<string | null>(null);
  const [seenFirm, setSeenFirm] = useState(firm);
  const [lastTint, setLastTint] = useState(tint);
  if (firm && !seenFirm) setSeenFirm(true);
  if (tint && lastTint !== tint) setLastTint(tint);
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
      masks.current.clear();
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

    if (firm && !firmImage.current)
      void firmSource.decode(0).then((image) => {
        firmImage.current = image;
      });
    function loadMask(index: number) {
      if (!tint || index < 137) return undefined;
      const key = maskIndex(index);
      const known = masks.current.get(key);
      if (known) return known;
      const mask: Frame = { status: 'loading' };
      masks.current.set(key, mask);
      void maskSource.decode(key).then((image) => {
        mask.image = image;
        mask.status = image ? 'ready' : 'failed';
      });
      return mask;
    }
    function load(index: number) {
      loadMask(index);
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
    const sugarBase =
      sugarBlend < 1 && target >= marks.sugar ? load(marks.coulis) : undefined;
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
        const mask = loadMask(candidate);
        if (
          !frame ||
          frame.status === 'loading' ||
          mask?.status === 'loading' ||
          (candidate > marks.coulis && sugarBase?.status === 'loading')
        ) {
          complete = false;
          break;
        }
        processed = candidate;
        if (frame.image) ready = { index: candidate, image: frame.image };
      }
      if (ready) {
        context.clearRect(0, 0, width, height);
        context.imageSmoothingQuality = 'high';
        if (
          sugarBase?.image &&
          ready.index > marks.coulis &&
          ready.index <= marks.sugar
        ) {
          context.drawImage(sugarBase.image, 0, 0, width, height);
          context.save();
          context.globalAlpha = sugarBlend;
          context.drawImage(ready.image, 0, 0, width, height);
          context.restore();
        } else context.drawImage(ready.image, 0, 0, width, height);
        if (firm && firmImage.current && ready.index >= marks.yogurt)
          context.drawImage(firmImage.current, 0, 0, width, height);
        const mask =
          tint && ready.index >= 137
            ? masks.current.get(maskIndex(ready.index))?.image
            : undefined;
        if (mask && tint) {
          context.save();
          context.filter = tint;
          context.drawImage(mask, 0, 0, width, height);
          context.restore();
        }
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
        if (cachedIndex === marks.coulis && sugarBase) continue;
        if (
          (offset < -rewindBuffer || offset > lookAhead) &&
          (nextGesture < 0 || nextGesture > nextGestureFrames)
        ) {
          frames.delete(cachedIndex);
        }
      }
      for (const [key, mask] of masks.current) {
        if (
          mask.status !== 'loading' &&
          Math.abs(key - maskIndex(index)) > 12 &&
          key !== marks.coulis
        )
          masks.current.delete(key);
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
  }, [
    firstFrame,
    still,
    target,
    width,
    height,
    frameSource,
    maskSource,
    tint,
    firm,
    sugarBlend,
  ]);

  const poster = still ? restUrl(target) : frameUrl(firstFrame);
  const blendSugar = sugarBlend < 1 && target === marks.sugar;
  const baseStill = blendSugar ? restUrl(marks.coulis) : stillUrl;
  return (
    <div
      className="composer-yogurt-base"
      data-still-frame={showStill ? target : undefined}
      data-media-tier={tier}
      data-target={target}
    >
      {!still && <canvas ref={canvas} width={width} height={height} />}
      <img
        className="composer-yogurt-poster"
        src={poster}
        alt=""
        width={width}
        height={height}
      />
      {stillUrl && (
        <img
          key={stillUrl}
          className="composer-yogurt-still"
          src={baseStill}
          alt=""
          width={1003}
          height={1229}
          decoding="async"
          onLoad={() => setLoadedStill(stillUrl)}
        />
      )}
      {blendSugar && (
        <img
          className="composer-yogurt-layer"
          src={stillUrl}
          alt=""
          width={1003}
          height={1229}
          style={{ '--yogurt-layer-opacity': sugarBlend } as CSSProperties}
        />
      )}
      {(seenFirm || firm) && (
        <img
          className="composer-yogurt-layer composer-yogurt-firm"
          src={firmUrl}
          alt=""
          width={1003}
          height={1229}
          style={{ '--yogurt-layer-opacity': firm ? 1 : 0 } as CSSProperties}
        />
      )}
      {(tint || lastTint) && target >= marks.coulis && (
        <img
          className="composer-yogurt-layer composer-yogurt-coulis"
          src={hdMask}
          alt=""
          width={1003}
          height={1229}
          style={
            {
              filter: tint ?? lastTint ?? undefined,
              '--yogurt-layer-opacity': tint ? 1 : 0,
            } as CSSProperties
          }
        />
      )}
    </div>
  );
}
