import { expect, test } from '@playwright/test';
import { beginYogurt } from '../composer-pilot.ts';

test('les calques HD changent la nuance et la texture sans ajouter de sucre à tort', async ({
  page,
}) => {
  test.setTimeout(60000);
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  const base = page.locator('.composer-yogurt-base');
  const frame = base.locator('canvas');
  await expect(base).toHaveAttribute('data-still-frame', '136', {
    timeout: 12000,
  });
  await expect(frame).toHaveAttribute(
    'width',
    (page.viewportSize()?.width ?? 1440) < 900 ? '640' : '800',
  );
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Vive et acidulée/ }).click();
  await expect(base).toHaveAttribute('data-still-frame', '176', {
    timeout: 12000,
  });
  const coulis = base.locator('.composer-yogurt-coulis');
  await expect(coulis).toBeVisible();
  await expect(coulis).toHaveCSS('filter', /hue-rotate\(34deg\)/);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Ferme/ }).click();
  await expect(base.locator('.composer-yogurt-firm')).toBeVisible();
  await expect(base).toHaveAttribute('data-still-frame', '176');
  await page.getByRole('button', { name: /^Sucré comme d’habitude/ }).click();
  await expect(base).toHaveAttribute('data-still-frame', '210', {
    timeout: 12000,
  });
  await page.getByRole('button', { name: /^Sans sucre ajouté/ }).click();
  await expect(base).toHaveAttribute('data-still-frame', '176', {
    timeout: 12000,
  });
  await page.getByRole('button', { name: /^Peu sucré/ }).click();
  await expect(base).toHaveAttribute('data-still-frame', '210', {
    timeout: 12000,
  });
  await expect(
    base.locator('.composer-yogurt-layer[style*="0.45"]'),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await expect(base.locator('.composer-yogurt-firm')).toHaveCSS('opacity', '0');
});
