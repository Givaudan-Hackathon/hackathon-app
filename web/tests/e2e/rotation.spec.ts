import { expect, test } from '@playwright/test';

test('la rotation du contenant conserve son volume et son image au repos', async ({
  page,
}) => {
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Boisson gazeuse', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  const turntable = page.locator('.composer-product-turntable');
  await expect(turntable).toHaveAttribute('data-rotation-frame', /^\d+$/);
  const result = await turntable.evaluate(async (element) => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas indisponible');

    const values: number[] = [];
    const tilts: number[] = [];
    const product = canvas.closest('.composer-scene-product');
    if (!product) throw new Error('Contenant indisponible');
    const observed = new Set<string>();
    await new Promise<void>((resolve) => {
      const sample = () => {
        const frame = canvas.dataset.rotationFrame;
        if (frame === undefined) {
          resolve();
          return;
        }
        if (!observed.has(frame)) {
          observed.add(frame);
          const row = context.getImageData(
            0,
            Math.floor(canvas.height / 2),
            canvas.width,
            1,
          ).data;
          let visible = 0;
          for (let i = 3; i < row.length; i += 4) {
            if (row[i] > 127) visible++;
          }
          values.push(visible);
          const transform = getComputedStyle(product).transform;
          const matrix = new DOMMatrixReadOnly(
            transform === 'none' ? undefined : transform,
          );
          tilts.push(Math.abs(matrix.b));
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    return { widths: values, tilts };
  });
  const { widths, tilts } = result;
  expect(Math.max(...tilts)).toBeGreaterThan(0.035);
  expect(widths.length).toBeGreaterThan(8);
  expect(Math.min(...widths)).toBeGreaterThan(Math.max(...widths) * 0.65);
  await expect(turntable).not.toHaveAttribute('data-rotation-frame', /./);
  await expect(page.locator('.composer-scene-product > img')).toBeVisible();
});

test('le mouvement réduit conserve le produit immobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Boisson gazeuse', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.locator('.composer-scene-product > img')).toBeVisible();
  await expect(page.locator('.composer-product-turntable')).toHaveCount(0);
});

for (const product of ['Glace ou sorbet', 'Crème dessert', 'Yaourt']) {
  test(
    product + ' conserve la face visible de son contenant',
    async ({ page }) => {
      const atlases: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('/rotations/')) atlases.push(request.url());
      });
      await page.goto('/#produit');
      await page
        .locator('.composer-choice--product')
        .filter({ has: page.getByText(product, { exact: true }) })
        .click();
      await page
        .getByRole('button', { name: 'Continuer', exact: true })
        .click();
      await page
        .getByRole('button', {
          name:
            product === 'Yaourt' ? /^Vacances au bord de la mer/ : /^Exotique/,
        })
        .click();

      const container = page.locator('.composer-scene-product');
      await expect(container).toBeVisible();
      await expect(container).toHaveCSS('transform', 'none');
      await page
        .getByRole('button', { name: 'Continuer', exact: true })
        .click();
      await expect(page.locator('[data-screen="gout"]')).toBeVisible();
      const rotates = await container.evaluate(async (element) => {
        let rotates = false;
        const until = performance.now() + 1500;
        await new Promise<void>((resolve) => {
          const sample = () => {
            if (element.querySelector('[data-rotation-frame]')) rotates = true;
            if (performance.now() < until) requestAnimationFrame(sample);
            else resolve();
          };
          sample();
        });
        return rotates;
      });
      expect(rotates).toBe(false);
      expect(atlases).toEqual([]);
      await expect(container.locator('img').first()).toBeVisible();
      await expect(container).toHaveCSS('transform', 'none');
    },
  );
}
