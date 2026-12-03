import { type CSSProperties, useEffect, useRef } from 'react';
import { createFrameSource } from './composer-frame-source.ts';
import { homeColors } from './composer-home-media.ts';
import {
  useComposerMediaTier,
  useComposerReducedMotion,
} from './composer-media.ts';

const root = '/assets/composer/home/';
const count = 120;
const frameName = (index: number) =>
  'f' + String(index + 1).padStart(3, '0') + '.webp';
const tiers = {
  desktop: {
    width: 1920,
    height: 1080,
    frame: (index: number) => root + frameName(index),
    start: root + 'debut-hd.webp',
    end: root + 'fin-hd.webp',
    posterWidth: 2560,
    posterHeight: 1440,
  },
  mobile: {
    width: 1280,
    height: 720,
    frame: (index: number) => root + 'mobile/' + frameName(index),
    start: root + 'mobile/f001.webp',
    end: root + 'mobile/f120.webp',
    posterWidth: 1280,
    posterHeight: 720,
  },
} as const;
type Tier = keyof typeof tiers;
const sources = {
  desktop: createFrameSource(tiers.desktop.frame, 3),
  mobile: createFrameSource(tiers.mobile.frame, 3),
};
const warmOrder = [
  ...new Set([
    0,
    119,
    ...Array.from({ length: 15 }, (_, i) => i * 8),
    ...Array.from({ length: count }, (_, i) => i),
  ]),
];
// Repères de la nouvelle prise : remplissage, mangue-passion, vanille, goutte.
const timeline = [
  [0, 0],
  [0.12, 6],
  [0.3, 44],
  [0.5, 100],
  [0.66, 160],
  [0.86, 224],
  [1, 239],
] as const;
function frameAt(progress: number) {
  for (let i = 1; i < timeline.length; i++) {
    const [end, last] = timeline[i];
    if (progress <= end) {
      const [start, first] = timeline[i - 1];
      return Math.min(
        119,
        Math.round(
          (first + ((progress - start) / (end - start)) * (last - first)) / 2,
        ),
      );
    }
  }
  return 119;
}
function smooth(value: number) {
  const n = Math.min(1, Math.max(0, value));
  return n * n * (3 - 2 * n);
}

function FrameSurface({
  tier,
  frame,
  progress,
}: {
  tier: Tier;
  frame: number;
  progress: number;
}) {
  const { width, height, start, end, posterWidth, posterHeight } = tiers[tier];
  const source = sources[tier];
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef(
    new Map<number, { image?: HTMLImageElement; ready: Promise<void> }>(),
  );
  // La séquence de l'écran actif reste la seule préchargée.
  useEffect(() => source.preload(warmOrder), [source]);
  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;
    const images = cache.current;
    let active = true;
    function paint() {
      if (!active || !node || !context) return;
      let best: { index: number; image: HTMLImageElement } | undefined;
      for (const [index, entry] of images)
        if (
          entry.image &&
          (!best || Math.abs(index - frame) < Math.abs(best.index - frame))
        )
          best = { index, image: entry.image };
      if (!best) return;
      const drawn = node.dataset.drawn;
      if (
        drawn !== undefined &&
        Math.abs(Number(drawn) - frame) <= Math.abs(best.index - frame)
      )
        return;
      context.imageSmoothingQuality = 'high';
      context.drawImage(best.image, 0, 0, width, height);
      node.dataset.drawn = String(best.index);
    }
    function load(index: number) {
      if (index < 0 || index >= count) return;
      const existing = images.get(index);
      if (existing) return existing.ready;
      const entry: { image?: HTMLImageElement; ready: Promise<void> } = {
        ready: Promise.resolve(),
      };
      entry.ready = source.decode(index).then((image) => {
        entry.image = image;
      });
      images.set(index, entry);
      return entry.ready;
    }
    // 1080p : cinq images à décoder autour du défilement (contre neuf avant).
    for (const index of images.keys())
      if (Math.abs(index - frame) > 5) images.delete(index);
    const offsets = [0, 1, -1, 2, -2];
    // Les images déjà en mémoire répondent immédiatement. Une destination
    // non téléchargée est demandée au bout de 55 ms : un saut de défilement
    // ne doit pas mettre en file tous les repères transitoires.
    for (const offset of offsets)
      if (source.hasFetched(frame + offset))
        void load(frame + offset)?.then(paint);
    const request = window.setTimeout(() => {
      void load(frame)?.then(paint);
      for (const offset of offsets.slice(1))
        if (source.hasFetched(frame + offset))
          void load(frame + offset)?.then(paint);
    }, 55);
    paint();
    return () => {
      active = false;
      window.clearTimeout(request);
    };
  }, [source, frame, width, height]);
  const startOpacity = 1 - smooth((progress - 0.05) / 0.04);
  const endOpacity = smooth((progress - 0.93) / 0.045);
  return (
    <div
      className="composer-home-frame"
      aria-hidden="true"
      data-media-tier={tier}
    >
      <canvas ref={canvas} width={width} height={height} />
      <img
        className="composer-home-poster"
        src={start}
        alt=""
        width={posterWidth}
        height={posterHeight}
        fetchPriority="high"
        decoding="async"
        style={{ '--home-poster-opacity': startOpacity } as CSSProperties}
      />
      {progress >= 0.87 && (
        <img
          className="composer-home-end-poster"
          src={end}
          alt=""
          width={posterWidth}
          height={posterHeight}
          decoding="async"
          style={{ opacity: endOpacity }}
        />
      )}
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
  const tier = useComposerMediaTier();
  const still = useComposerReducedMotion();
  const fraction = Math.max(0, Math.min(1, progress));
  const frame = frameAt(fraction);
  const { end, posterWidth, posterHeight } = tiers[tier];
  return (
    <div
      className={['composer-home-visual', className].filter(Boolean).join(' ')}
      style={{ '--composer-home-color': homeColors[frame] } as CSSProperties}
      aria-hidden="true"
    >
      {still ? (
        <img
          src={end}
          alt=""
          width={posterWidth}
          height={posterHeight}
          className="composer-home-frame"
          fetchPriority="high"
        />
      ) : (
        <FrameSurface
          key={tier}
          tier={tier}
          frame={frame}
          progress={fraction}
        />
      )}
    </div>
  );
}
