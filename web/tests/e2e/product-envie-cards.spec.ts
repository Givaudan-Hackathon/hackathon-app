import { expect, test, type Locator } from '@playwright/test';
import { preparePilot } from '../composer-pilot.ts';

async function expectTranslucent(card: Locator) {
  await expect(card).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.5)');
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toHaveCSS('border-top-width', '2px');
}

async function expectSelected(card: Locator) {
  await expect(card).toHaveCSS('border-top-width', '2px');
  await expect(card).toHaveCSS('border-top-color', 'rgb(30, 26, 21)');
  await expect(card.locator('.composer-choice-check')).toHaveCount(0);
}

test('les cartes Produit et Envie sont translucides et la sélection est signalée par une bordure foncée sans coche', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#produit');
  for (const button of await page
    .getByRole('navigation', { name: 'Étapes du parcours' })
    .getByRole('button')
    .all())
    await expect(button).toHaveCSS('opacity', '1');

  const product = page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) });
  await expectTranslucent(product);
  await product.click();
  const exotic = page.getByRole('button', { name: /^Exotique/ });
  await expectTranslucent(exotic);
  await exotic.click();
  await expectSelected(exotic);

  const garden = page.getByRole('button', { name: /^Fraîcheur du jardin/ });
  await garden.click();
  await expectSelected(garden);
  await expect(exotic).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expectTranslucent(product);
  await expectSelected(product);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.locator('[data-screen="envie"]')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('on peut continuer avec un produit sélectionné avant la fin de l’animation', async ({
  page,
}) => {
  await page.goto('/#produit');
  const product = page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) });
  await product.click();
  await page
    .locator('[data-composition-step="produit"] .composer-dock-inline')
    .getByRole('button', { name: 'Continuer', exact: true })
    .click();
  await expect(page.locator('[data-screen="envie"]')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /votre yaourt/ }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('les cartes Nuance et Texture utilisent la même sélection sans coche', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparePilot(page);
  await page.getByRole('button', { name: /Modifier la texture/ }).click();
  const texture = page.getByRole('button', { name: /^Onctueux/ });
  await expectTranslucent(texture);
  await expectSelected(texture);
  await page.getByRole('button', { name: 'Annuler la modification' }).click();
  await page.getByRole('button', { name: /Modifier la nuance/ }).click();
  const nuance = page.getByRole('button', { name: /^Mûre et juteuse/ });
  await expectTranslucent(nuance);
  await expectSelected(nuance);
});
