import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import './composer-ingredient-clips.css';

const clipNames = new Set(['ananas']);
const mediaDirectory = '/assets/composer/ingredients/';
const clipDuration = 1240;
const mediaTimeout = 5000;
const ananasSceneDuration = 3459;
const ananasScenePath = mediaDirectory + 'ananas-yaourt';

// Deux variantes de la vidéo ananas sont disponibles. Les octets restent prêts pendant
// le parcours et l'URL ne change jamais pendant une lecture.
const warmedVideos = new Map<string, string | null>();

function warmVideo(path: string) {
  if (warmedVideos.has(path)) return;
  warmedVideos.set(path, null);
  void fetch(path)
    .then((response) => (response.ok ? response.blob() : undefined))
    .then((blob) => {
      if (blob) warmedVideos.set(path, URL.createObjectURL(blob));
      else warmedVideos.delete(path);
    })
    .catch(() => warmedVideos.delete(path));
}

export function preloadIngredientVideos(fullSceneAnanas: boolean) {
  warmVideo(
    (fullSceneAnanas ? ananasScenePath : mediaDirectory + 'ananas') + '.webm',
  );
}

function usePreparedVideo(path: string) {
  const [source] = useState(() => warmedVideos.get(path) ?? path);
  return source;
}

export function hasIngredientClip(fruit: string) {
  return clipNames.has(fruit);
}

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
  const videoSource = usePreparedVideo(path + '.webm');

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
          src={videoSource}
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

function AnanasScene({
  playing,
  onFinish,
}: {
  playing: boolean;
  onFinish(fruit: string): void;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [animateOnMount] = useState(playing);
  const [fallback, setFallback] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const videoSource = usePreparedVideo(ananasScenePath + '.webm');

  useLayoutEffect(() => {
    setAnchor(
      marker.current?.parentElement?.querySelector<HTMLElement>(
        '.composer-yogurt-art',
      ) ?? null,
    );
  }, []);

  useLayoutEffect(() => {
    const element = layer.current;
    const stage = anchor?.closest('.composer-scene');
    if (!anchor || !element || !stage) return;

    const resize = () => {
      const artTop = anchor.getBoundingClientRect().top;
      const stageTop = stage.getBoundingClientRect().top;
      element.style.setProperty(
        '--ananas-top-clip',
        Math.max(0, stageTop - artTop + 2) + 'px',
      );
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(anchor);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [anchor, playing]);

  const switchToFallback = () => {
    setMediaReady(false);
    setFallback(true);
  };

  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(
      () => {
        if (fallback) onFinish('ananas');
        else {
          setMediaReady(false);
          setFallback(true);
        }
      },
      fallback && mediaReady
        ? ananasSceneDuration
        : mediaTimeout + (mediaReady ? ananasSceneDuration : 0),
    );
    return () => window.clearTimeout(timeout);
  }, [fallback, mediaReady, onFinish, playing]);

  const showPoster = !playing && posterReady;
  const showMedia = animateOnMount && !showPoster;
  const ready = showPoster || (showMedia && mediaReady);

  return (
    <>
      <span ref={marker} hidden />
      {anchor &&
        createPortal(
          <div
            ref={layer}
            className="composer-ananas-scene"
            data-ingredient-clip={playing ? 'ananas' : undefined}
            data-ingredient-clip-poster={playing ? undefined : 'ananas'}
            data-ready={ready}
            aria-hidden="true"
          >
            <img
              src={ananasScenePath + '-final.webp'}
              alt=""
              width={500}
              height={551}
              hidden={!showPoster}
              onLoad={() => setPosterReady(true)}
            />
            {showMedia &&
              (fallback ? (
                <img
                  src={ananasScenePath + '.webp'}
                  alt=""
                  width={500}
                  height={551}
                  hidden={!mediaReady}
                  onLoad={() => setMediaReady(true)}
                  onError={() => onFinish('ananas')}
                />
              ) : (
                <video
                  src={videoSource}
                  width={500}
                  height={551}
                  muted
                  playsInline
                  preload="auto"
                  hidden={!mediaReady}
                  onLoadedData={({ currentTarget: video }) => {
                    if (!hasTransparency(video)) {
                      switchToFallback();
                      return;
                    }
                    setMediaReady(true);
                    video.dataset.decoded = 'true';
                    if (playing)
                      void video.play().catch(() => {
                        if (video.isConnected) switchToFallback();
                      });
                  }}
                  onEnded={() => onFinish('ananas')}
                  onError={switchToFallback}
                />
              ))}
          </div>,
          anchor,
        )}
    </>
  );
}

export function ComposerIngredientClips({
  fruits,
  enabled,
  fullSceneAnanas = false,
}: {
  fruits: readonly string[];
  enabled: boolean;
  fullSceneAnanas?: boolean;
}) {
  const selection = fruits.filter(hasIngredientClip).join(',');
  const previous = useRef(selection);
  const [queue, setQueue] = useState<string[]>([]);
  const [ananasComplete, setAnanasComplete] = useState(() =>
    selection.split(',').includes('ananas'),
  );

  useEffect(() => {
    const current = selection ? selection.split(',') : [];
    const old = previous.current.split(',');
    previous.current = selection;
    const hasAnanas = current.includes('ananas');
    if (!enabled) {
      setQueue((pending) => (pending.length ? [] : pending));
      setAnanasComplete(hasAnanas);
      return;
    }
    if (!hasAnanas || !old.includes('ananas')) setAnanasComplete(false);
    const added = current.filter((fruit) => !old.includes(fruit));
    setQueue((pending) => {
      const kept = pending.filter((fruit) => current.includes(fruit));
      return kept.length === pending.length && !added.length
        ? pending
        : [...kept, ...added];
    });
  }, [enabled, selection]);

  const finish = useCallback((fruit: string) => {
    if (fruit === 'ananas') setAnanasComplete(true);
    setQueue((pending) => pending.filter((name) => name !== fruit));
  }, []);

  const next = queue.find((fruit) => fruits.includes(fruit));
  const playingAnanas = enabled && next === 'ananas';
  const showAnanasScene =
    fullSceneAnanas &&
    fruits.includes('ananas') &&
    (playingAnanas || ananasComplete || !enabled);

  return (
    <>
      {showAnanasScene && (
        <AnanasScene playing={playingAnanas} onFinish={finish} />
      )}
      {enabled && next && (!fullSceneAnanas || next !== 'ananas') && (
        <IngredientClip key={next} fruit={next} onFinish={finish} />
      )}
    </>
  );
}
