// Conserver les octets compressés, pas toute la séquence décodée en RAM.
export function createFrameSource(
  urlFor: (index: number) => string,
  concurrency = 8,
) {
  const bytes = new Map<number, Promise<Blob | undefined>>();
  const fetched = new Set<number>();

  function fetchFrame(
    index: number,
    priority: RequestPriority = 'auto',
  ): Promise<Blob | undefined> {
    const known = bytes.get(index);
    if (known) return known;
    const request = fetch(urlFor(index), { priority })
      .then((response) => (response.ok ? response.blob() : undefined))
      .catch(() => undefined)
      .then((blob) => {
        if (!blob) bytes.delete(index);
        // Une URL manquante ne doit pas bloquer indéfiniment le lecteur :
        // le décodage signalera ensuite l'échec comme pour les autres images.
        fetched.add(index);
        return blob;
      });
    bytes.set(index, request);
    return request;
  }

  function preload(order: readonly number[]): () => void {
    let stopped = false;
    let cursor = 0;
    async function worker() {
      while (!stopped && cursor < order.length) {
        const index = order[cursor++];
        await fetchFrame(index, concurrency < 8 ? 'low' : 'auto');
      }
    }
    for (let i = 0; i < concurrency; i++) void worker();
    return () => {
      stopped = true;
    };
  }

  async function decode(index: number): Promise<HTMLImageElement | undefined> {
    const blob = await fetchFrame(index, 'high');
    if (!blob) return undefined;
    const image = new Image();
    image.decoding = 'async';
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      return image;
    } catch {
      return undefined;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return { preload, decode, hasFetched: (index: number) => fetched.has(index) };
}
