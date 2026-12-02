import { expect, test } from '@playwright/test';

type FrameProbe = Window & { sequenceFrames: number[] };

test('la séquence du yaourt précharge les images et ne saute pas la chute des fruits sur un réseau lent', async ({
  page,
}) => {
  test.setTimeout(45_000);
  let requests = 0;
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
    requests++;
    await new Promise<void>((resolve) => setTimeout(resolve, 650));
    await route.continue();
  });

  await page.goto('/#produit');
  await expect.poll(() => requests).toBeGreaterThanOrEqual(8);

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
