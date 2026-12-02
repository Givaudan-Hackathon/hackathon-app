import { expect, test } from '@playwright/test';
import { beginYogurt } from '../composer-pilot.ts';

test('l’accueil conserve le logo sans afficher le parcours avant de commencer', async ({
  page,
}) => {
  await page.goto('/');
  const progress = page.getByRole('navigation', { name: 'Étapes du parcours' });
  await expect(
    page.getByRole('button', { name: 'Givaudan, retour à l’accueil' }),
  ).toBeVisible();
  await expect(progress).toHaveCount(0);
  await page.getByRole('button', { name: 'Commencer directement' }).click();
  await expect(progress).toBeVisible();
  await expect(progress.locator('li')).toHaveCount(4);
});

test('le logo demande confirmation et recommence avec une composition vide', async ({
  page,
}) => {
  await beginYogurt(page);
  const mango = page.locator('[data-fruit-id="mangue"]');
  await mango.click();

  const home = page.getByRole('button', {
    name: 'Givaudan, retour à l’accueil',
  });
  const rejected = page.waitForEvent('dialog').then(async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('seront perdues');
    await dialog.dismiss();
  });
  await home.click();
  await rejected;
  await expect(page).toHaveURL(/#gout$/);
  await expect(mango).toHaveAttribute('aria-pressed', 'true');

  const accepted = page
    .waitForEvent('dialog')
    .then((dialog) => dialog.accept());
  await home.click();
  await accepted;
  await expect(page.locator('[data-screen="accueil"]')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Étapes du parcours' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Commencer directement' }).click();
  await expect(
    page.locator('.composer-choice--product[aria-pressed="true"]'),
  ).toHaveCount(0);
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  const exotic = page.getByRole('button', { name: /^Exotique/ });
  await expect(exotic).toHaveAttribute('aria-pressed', 'false');
  await exotic.click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(mango).toHaveAttribute('aria-pressed', 'false');
});

test('le retour navigateur annule la sortie ou efface le parcours selon le choix', async ({
  page,
}) => {
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.goBack();
  await expect(page).toHaveURL(/#envie$/);
  await page.goBack();
  await expect(page).toHaveURL(/#produit$/);

  const rejected = page
    .waitForEvent('dialog')
    .then((dialog) => dialog.dismiss());
  await page.goBack();
  await rejected;
  await expect(page).toHaveURL(/#produit$/);
  await expect(
    page.locator('.composer-choice--product[aria-pressed="true"]'),
  ).toHaveCount(1);
  await page.goForward();
  await expect(page).toHaveURL(/#envie$/);
  await expect(page.getByRole('button', { name: /^Exotique/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.goBack();
  const accepted = page
    .waitForEvent('dialog')
    .then((dialog) => dialog.accept());
  await page.goBack();
  await accepted;
  await expect(page.locator('[data-screen="accueil"]')).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-screen="produit"]')).toBeVisible();
  await expect(
    page.locator('.composer-choice--product[aria-pressed="true"]'),
  ).toHaveCount(0);

  // Les entrées d'historique abandonnées ne restaurent pas le brouillon effacé.
  await page.goForward();
  await expect(page.locator('[data-screen="accueil"]')).toBeVisible();
});

test('le changement direct du fragment accueil respecte aussi le choix', async ({
  page,
}) => {
  await beginYogurt(page);
  const mango = page.locator('[data-fruit-id="mangue"]');
  await mango.click();
  const rejected = page
    .waitForEvent('dialog')
    .then((dialog) => dialog.dismiss());
  await page.evaluate(() => {
    window.location.hash = '#accueil';
  });
  await rejected;
  await expect(page).toHaveURL(/#gout$/);
  await expect(mango).toHaveAttribute('aria-pressed', 'true');

  const accepted = page
    .waitForEvent('dialog')
    .then((dialog) => dialog.accept());
  await page.evaluate(() => {
    window.location.hash = '#accueil';
  });
  await accepted;
  await expect(page.locator('[data-screen="accueil"]')).toBeVisible();
});
