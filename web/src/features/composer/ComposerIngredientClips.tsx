import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import './composer-ingredient-clips.css';

const clipNames = new Set(['ananas', 'banane']);
const mediaDirectory = '/assets/composer/ingredients/';
const clipDuration = 1240;
const mediaTimeout = 5000;

function hasTransparency(video: HTMLVideoElement) {
  const sample = document.createElement('canvas');
  sample.width = sample.height = 1;
  const context = sample.getContext('2d');
  if (!context) return false;
  try {
    // Le coin haut gauche ne contient jamais de fruit dans les clips détourés.
    context.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data[3] < 16;
  } catch {
    return false;
  }
}

function IngredientClip({
  fruit,
  onFinish,
}: {
  fruit: string;
  onFinish(fruit: string): void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const fallbackEnd = useRef<number | undefined>(undefined);
  const [fallback, setFallback] = useState(false);
  const path = mediaDirectory + fruit;

  useLayoutEffect(() => {
    const element = layer.current;
    const product = element?.parentElement?.querySelector<HTMLElement>(
      '.composer-scene-product',
    );
    if (!element || !product) return;
    const anchor = () => {
      const rim = product.offsetTop + product.offsetHeight * 0.14;
      element.style.setProperty(
        '--ingredient-clip-rim',
        Math.max(12, rim) + 'px',
      );
    };
    anchor();
    const observer = new ResizeObserver(anchor);
    observer.observe(product);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(
      () => (fallback ? onFinish(fruit) : setFallback(true)),
      mediaTimeout,
    );
    return () => window.clearTimeout(timeout);
  }, [fallback, fruit, onFinish]);

  useEffect(() => () => window.clearTimeout(fallbackEnd.current), []);

  return (
    <div
      ref={layer}
      className="composer-ingredient-clip"
      data-ingredient-clip={fruit}
      aria-hidden="true"
    >
      {fallback ? (
        <img
          src={path + '.webp'}
          alt=""
          width={384}
          height={384}
          onLoad={() => {
            window.clearTimeout(fallbackEnd.current);
            fallbackEnd.current = window.setTimeout(
              () => onFinish(fruit),
              clipDuration,
            );
          }}
          onError={() => onFinish(fruit)}
        />
      ) : (
        <video
          src={path + '.webm'}
          width={384}
          height={384}
          muted
          playsInline
          preload="auto"
          onLoadedData={({ currentTarget: video }) => {
            if (!hasTransparency(video)) {
              setFallback(true);
              return;
            }
            video.dataset.decoded = 'true';
            void video.play().catch(() => {
              if (video.isConnected) setFallback(true);
            });
          }}
          onEnded={() => onFinish(fruit)}
          onError={() => setFallback(true)}
        />
      )}
    </div>
  );
}

export function ComposerIngredientClips({
  fruits,
  enabled,
}: {
  fruits: readonly string[];
  enabled: boolean;
}) {
  const selection = fruits.filter((fruit) => clipNames.has(fruit)).join(',');
  const previous = useRef(selection);
  const [queue, setQueue] = useState<string[]>([]);

  useEffect(() => {
    const current = selection ? selection.split(',') : [];
    const old = previous.current.split(',');
    previous.current = selection;
    if (!enabled) {
      setQueue((pending) => (pending.length ? [] : pending));
      return;
    }
    const added = current.filter((fruit) => !old.includes(fruit));
    setQueue((pending) => {
      const kept = pending.filter((fruit) => current.includes(fruit));
      return kept.length === pending.length && !added.length
        ? pending
        : [...kept, ...added];
    });
  }, [enabled, selection]);

  const finish = useCallback((fruit: string) => {
    setQueue((pending) => pending.filter((name) => name !== fruit));
  }, []);

  const next = queue.find((fruit) => fruits.includes(fruit));
  return enabled && next ? (
    <IngredientClip key={next} fruit={next} onFinish={finish} />
  ) : null;
}
