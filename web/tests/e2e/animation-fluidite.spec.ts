import { expect, test } from '@playwright/test';

type FrameProbe = Window & { sequenceFrames: number[] };

test('la séquence du yaourt précharge les images et ne saute pas la chute des fruits sur un réseau lent', async ({
  page,
}) => {
  test.setTimeout(45_000);
  const firstRequests: number[] = [];
  await page.addInitScript(() => {
    const probe = window as unknown as FrameProbe;
    probe.sequenceFrames = [];
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        if (
          target instanceof HTMLCanvasElement &&
          target.closest('.composer-yogurt-base') &&
          target.dataset.drawn !== undefined
        )
          probe.sequenceFrames.push(Number(target.dataset.drawn));
      }
    });
    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-drawn'],
    });
  });
  await page.route('**/assets/composer/yogurt/p*.webp', async (route) => {
    const frame = route
      .request()
      .url()
      .match(/p(\d+)\.webp$/);
    if (frame) firstRequests.push(Number(frame[1]) - 1);
    await new Promise<void>((resolve) => setTimeout(resolve, 650));
    await route.continue();
  });

  await page.goto('/#produit');
  await expect.poll(() => firstRequests.length).toBeGreaterThanOrEqual(8);
  expect(firstRequests.slice(0, 8).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 8 }, (_, index) => index),
  );

  const frame = page.locator('.composer-yogurt-base canvas');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await expect(frame).toHaveAttribute('data-drawn', '62', { timeout: 15_000 });

  const resetProbe = () =>
    page.evaluate(() => {
      (window as unknown as FrameProbe).sequenceFrames = [];
    });

  const checkContinuity = async (start: number, target: number) => {
    await expect(frame).toHaveAttribute('data-drawn', String(target), {
      timeout: 15_000,
    });
    const frames = await page.evaluate(
      () => (window as unknown as FrameProbe).sequenceFrames,
    );
    expect(frames.at(-1)).toBe(target);
    expect(frames.length).toBeGreaterThanOrEqual(
      Math.floor((target - start) * 0.8),
    );
    expect(
      Math.max(...frames.map((n, i) => Math.abs(n - (frames[i - 1] ?? start)))),
    ).toBeLessThanOrEqual(3);
  };

  await resetProbe();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await checkContinuity(62, 88);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(frame).toHaveAttribute('data-drawn', '94');
  await resetProbe();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await checkContinuity(94, 124);
});

test('la première prise du yaourt se joue sans saccades sur une connexion 4G froide', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(45_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditionsByRule', {
    offline: false,
    matchedNetworkConditions: [
      {
        urlPattern: new URL('/assets/composer/yogurt/*', baseURL).href,
        latency: 120,
        downloadThroughput: 300000,
        uploadThroughput: 93750,
      },
    ],
  });
  await page.goto('/#produit');
  const samples = page.evaluate(
    () =>
      new Promise<{ frame: number; time: number }[]>((resolve) => {
        const frames: { frame: number; time: number }[] = [];
        const observer = new MutationObserver(() => {
          const canvas = document.querySelector<HTMLCanvasElement>(
            '.composer-yogurt-base canvas[data-drawn]',
          );
          if (!canvas) return;
          const frame = Number(canvas.dataset.drawn);
          if (frame > 0 && frames.at(-1)?.frame !== frame) {
            frames.push({ frame, time: performance.now() });
          }
          if (frame === 62) {
            observer.disconnect();
            clearTimeout(timeout);
            resolve(frames);
          }
        });
        const timeout = setTimeout(() => {
          observer.disconnect();
          resolve(frames);
        }, 15000);
        observer.observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-drawn'],
        });
      }),
  );
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  const frames = await samples;
  expect(frames.at(-1)?.frame).toBe(62);
  expect(frames.length).toBeGreaterThanOrEqual(57);
  const gaps = frames
    .slice(1)
    .map((frame, index) => frame.time - frames[index].time);
  // L'attente initiale du tampon est volontaire; mesurer le mouvement
  // seulement, avec une tolérance pour les machines de test chargées.
  expect(gaps.filter((gap) => gap > 120).length).toBeLessThanOrEqual(1);
  await expect(page.locator('.composer-yogurt-base')).toHaveAttribute(
    'data-still-frame',
    '62',
  );
  await cdp.detach();
});

test('un arrêt HD lent conserve le canvas et ne montre pas un visuel de la mauvaise étape', async ({
  page,
}) => {
  await page.route('**/assets/composer/yogurt/rest-095.webp', async (route) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 1600));
    await route.continue();
  });
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  const base = page.locator('.composer-yogurt-base');
  const canvas = base.locator('canvas');
  await expect(base).toHaveAttribute('data-still-frame', '62');
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await expect(base).toHaveAttribute('data-still-frame', '88');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(canvas).toHaveAttribute('data-drawn', '94');
  await expect(canvas).toBeVisible();
  await expect(base).not.toHaveAttribute('data-still-frame', '94');
  await expect(base).toHaveAttribute('data-still-frame', '94');
  await expect(canvas).toBeHidden();
  const passion = page.locator('[data-fruit-id="fruit-de-la-passion"]');
  await passion.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-drawn')))
    .toBeGreaterThan(96);
  await passion.click();
  await expect(base).toHaveAttribute('data-still-frame', '94');
  await expect(canvas).toHaveAttribute('data-drawn', '94');
});

test('le remplacement du pot par son image HD se fait progressivement sans flash', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  const base = page.locator('.composer-yogurt-base');
  await expect(base).toHaveAttribute('data-still-frame', '62');
  await expect(base.locator('canvas')).toBeHidden();

  const samples = page.evaluate(
    () =>
      new Promise<{ opacity: number; canvasVisible: boolean }[]>((resolve) => {
        const frames: { opacity: number; canvasVisible: boolean }[] = [];
        const start = performance.now();
        const measure = () => {
          const root = document.querySelector('.composer-yogurt-base');
          const canvas = root?.querySelector('canvas');
          const image = root?.querySelector('.composer-yogurt-still');
          if (
            root?.getAttribute('data-still-frame') === '88' &&
            canvas &&
            image
          ) {
            const opacity = Number(getComputedStyle(image).opacity);
            const canvasVisible =
              getComputedStyle(canvas).visibility === 'visible';
            frames.push({ opacity, canvasVisible });
            if (opacity === 1 && !canvasVisible) {
              resolve(frames);
              return;
            }
          }
          if (performance.now() - start > 10000) {
            resolve(frames);
            return;
          }
          requestAnimationFrame(measure);
        };
        requestAnimationFrame(measure);
      }),
  );
  await page.getByRole('button', { name: /^Exotique/ }).click();
  const frames = await samples;
  expect(
    frames.some(
      ({ opacity, canvasVisible }) =>
        opacity > 0 && opacity < 1 && canvasVisible,
    ),
  ).toBe(true);
  expect(
    frames.every(
      ({ opacity, canvasVisible }) => canvasVisible || opacity === 1,
    ),
  ).toBe(true);
  expect(frames.at(-1)).toEqual({ opacity: 1, canvasVisible: false });
});

test('le mouvement réduit utilise directement le pot fixe en haute définition', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  const base = page.locator('.composer-yogurt-base');
  await expect(base).toHaveAttribute('data-still-frame', '62');
  await expect(base.locator('canvas')).toHaveCount(0);
  await expect(base.locator('.composer-yogurt-still')).toHaveCSS(
    'transition-duration',
    '0s',
  );
  await expect(base.locator('.composer-yogurt-still')).toHaveJSProperty(
    'naturalWidth',
    1000,
  );
});

test('la séquence d’accueil utilise également les images intermédiaires du prototype', async ({
  page,
}) => {
  const requested = new Set<string>();
  page.on('request', (request) => {
    if (request.url().includes('/assets/composer/home/'))
      requested.add(request.url().split('/').at(-1) ?? '');
  });
  await page.goto('/');
  await expect.poll(() => requested.has('f002.webp')).toBe(true);
  const canvas = page.locator('.composer-home-frame canvas');
  await expect(canvas).toHaveAttribute('data-drawn', '0');
  await page.evaluate(() =>
    window.scrollTo(0, document.body.scrollHeight * 0.45),
  );
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-drawn')))
    .toBeGreaterThan(20);
});
