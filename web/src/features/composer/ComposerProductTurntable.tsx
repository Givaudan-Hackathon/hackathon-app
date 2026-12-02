import { useCallback, useEffect, useRef } from 'react';
import './composer-product-turntable.css';

const columns = 6;
const rows = 6;
const frameCount = columns * rows;
const duration = 1360;
const displayOnlyProducts = new Set([
  'pot-onctueux',
  'pot-ferme',
  'creme',
  'glace',
]);

type TurntableAtlas = {
  image: HTMLImageElement;
  referenceHeight: number;
};

export function useProductTurntable(
  silhouette: string | undefined,
  still: boolean,
) {
  const atlas = useRef<Promise<TurntableAtlas | undefined> | null>(null);
  const displayOnly =
    silhouette !== undefined && displayOnlyProducts.has(silhouette);

  useEffect(() => {
    if (!silhouette || still || displayOnly) return;
    const image = new Image();
    image.src = '/assets/composer/rotations/' + silhouette + '.webp';
    const referenceHeight = silhouette === 'pot-onctueux' ? 551 : 360;
    const request = image.decode().then(
      () => ({ image, referenceHeight }),
      () => undefined,
    );
    atlas.current = request;
    return () => {
      atlas.current = null;
    };
  }, [silhouette, still, displayOnly]);

  return useCallback(
    (canvas: HTMLCanvasElement, direction: number) => {
      const product = canvas.closest<HTMLElement>('.composer-scene-product');

      // Les pots ouverts gardent leur visuel de face. Seule leur arrivée
      // accompagne le changement d'écran, sans retournement du contenu.
      if (displayOnly) {
        const arrival = product?.animate(
          [
            { transform: 'translateY(10px)', opacity: 0.85 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 440, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        );
        return () => arrival?.cancel();
      }

      const request = atlas.current;
      let cancelled = false;
      let animation = 0;
      let productMotion: Animation | undefined;
      const context = canvas.getContext('2d');

      function stop() {
        cancelled = true;
        cancelAnimationFrame(animation);
        productMotion?.cancel();
        delete canvas.dataset.rotationFrame;
      }

      if (!request || !context) return stop;

      void request.then((decoded) => {
        if (!decoded || cancelled || !canvas.isConnected) return;
        const { image, referenceHeight } = decoded;
        const width = image.naturalWidth / columns;
        const height = image.naturalHeight / rows;
        if (!Number.isInteger(width) || !Number.isInteger(height)) return;

        canvas.width = width;
        canvas.height = height;
        canvas.style.setProperty(
          '--turntable-height',
          String(height / referenceHeight),
        );
        context.imageSmoothingQuality = 'high';
        let drawn = -1;
        let started: number | undefined;

        function paint(now: number) {
          if (cancelled) return;
          if (started === undefined) {
            started = now;
            // Le contenant et son contenu basculent ensemble. Le pivot reste
            // au milieu du produit et la rotation retrouve le cadrage initial.
            productMotion = product?.animate(
              [
                { transform: 'none' },
                {
                  transform:
                    'translateY(-5px) rotate(' + -direction * 5 + 'deg)',
                  offset: 0.27,
                },
                {
                  transform:
                    'translateY(-5px) rotate(' + direction * 4 + 'deg)',
                  offset: 0.72,
                },
                { transform: 'none' },
              ],
              { duration, easing: 'ease-in-out' },
            );
          }
          const progress = Math.min(1, (now - started) / duration);
          if (progress === 1) {
            stop();
            return;
          }

          // Les vues proviennent d'un véritable volume. La courbe facilite
          // le raccord avec l'image immobile au départ et à l'arrivée.
          const eased = progress * progress * (3 - 2 * progress);
          const angle = Math.floor(eased * frameCount);
          const index = (frameCount - direction * angle) % frameCount;
          if (index !== drawn && image && context) {
            context.clearRect(0, 0, width, height);
            context.drawImage(
              image,
              (index % columns) * width,
              Math.floor(index / columns) * height,
              width,
              height,
              0,
              0,
              width,
              height,
            );
            canvas.dataset.rotationFrame = String(index);
            drawn = index;
          }
          animation = requestAnimationFrame(paint);
        }

        animation = requestAnimationFrame(paint);
      });

      return stop;
    },
    [displayOnly],
  );
}
