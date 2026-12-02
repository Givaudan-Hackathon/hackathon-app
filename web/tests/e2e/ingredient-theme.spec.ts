import { expect, type Page, test } from '@playwright/test';
import { beginYogurt } from '../composer-pilot.ts';

function themeHue(page: Page) {
  return page
    .locator('.composer')
    .evaluate((element) =>
      (element as HTMLElement).style.getPropertyValue('--composer-hue'),
    );
}

async function expectTheme(page: Page, word: string, hue?: string) {
  await expect(page.locator('[data-stage-word]')).toHaveText(word);
  if (hue) await expect.poll(() => themeHue(page)).toBe(hue);
}

async function addTaste(page: Page, taste: string) {
  await page.getByRole('textbox', { name: 'Un autre goût ?' }).fill(taste);
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
}

test('la couleur et le titre suivent le dernier goût, y compris les saisies libres et les retraits', async ({
  page,
}) => {
  await beginYogurt(page);
  await expectTheme(page, 'Exotique', '#ff9f1c');
  const mango = page.locator('[data-fruit-id="mangue"]');
  const banana = page.locator('[data-fruit-id="banane"]');

  await mango.click();
  await expectTheme(page, 'Mangue', '#ee9000');
  await addTaste(page, 'banane');
  await expectTheme(page, 'Banane', '#f2cf3e');
  await addTaste(page, 'vanille');
  await expectTheme(page, 'Vanille', '#e8ca8c');
  await addTaste(page, 'fraise');
  await expectTheme(page, 'Fraise');
  expect(await themeHue(page)).toContain('#dd3b27');

  await page.locator('[data-fruit-id="fraise"]').click();
  await expectTheme(page, 'Vanille', '#e8ca8c');
  await mango.click();
  await expectTheme(page, 'Vanille', '#e8ca8c');
  await page.getByRole('button', { name: 'Retirer vanille' }).click();
  await expectTheme(page, 'Banane', '#f2cf3e');
  await banana.click();
  await expectTheme(page, 'Exotique', '#ff9f1c');

  await addTaste(page, 'poivre long');
  await expectTheme(page, 'Poivre long', '#ff9f1c');
  await addTaste(page, 'vanilla');
  await expectTheme(page, 'Vanilla', '#e8ca8c');
});

test('le retour aux produits et aux envies retrouve leurs thèmes sans être dominé par un goût déjà choisi', async ({
  page,
}) => {
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await expectTheme(page, 'Mangue', '#ee9000');

  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page.locator('[data-screen="envie"]')).toBeVisible();
  await expectTheme(page, 'Exotique', '#ff9f1c');
  await page
    .getByRole('button', { name: /^Vacances au bord de la mer/ })
    .click();
  await expectTheme(page, 'Bord de mer', '#3ec1d9');

  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page.locator('[data-screen="produit"]')).toBeVisible();
  await expectTheme(page, 'Yaourt', '#f7c25e');
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Eau aromatisée', { exact: true }) })
    .click();
  await expectTheme(page, 'Eau aromatisée', '#5ec2ec');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.locator('[data-screen="envie"]')).toBeVisible();
  // Une nouvelle catégorie n'emprunte pas la teinte de la mangue.
  expect(await themeHue(page)).not.toBe('#ee9000');
});
