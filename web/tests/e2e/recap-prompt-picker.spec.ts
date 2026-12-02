import { expect, test } from '@playwright/test';
import {
  beginYogurt,
  expectNoOverflow,
  preparePilot,
} from '../composer-pilot.ts';

test('le récapitulatif rédige la demande à partir des choix et la met à jour', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparePilot(page);

  const prompt = page.getByRole('region', { name: 'Votre demande' });
  await expect(prompt).toContainText(/je prépare un yaourt/i);
  await expect(prompt).toContainText(/mangue et fruit de la passion/i);
  await expect(prompt).toContainText('Exotique');
  await expect(prompt).toContainText('mûre et juteuse');
  await expect(prompt).toContainText('onctueuse');

  const constraints = page.getByRole('textbox', {
    name: /^Contraintes supplémentaires/,
  });
  await expect(constraints).toHaveValue('');
  await constraints.fill('Sans colorant');
  await expect(prompt).toContainText('Sans colorant');

  await page.getByRole('button', { name: /Modifier le goût/ }).click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(prompt).not.toContainText('fruit de la passion');

  await page.getByRole('button', { name: /Modifier le sucre/ }).click();
  await page.getByRole('button', { name: 'Sans sucre ajouté' }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(prompt).toContainText('sans sucre ajouté');
  await expect(constraints).toHaveValue('Sans colorant');
});

test('les images des contenants sont entièrement cadrées', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#produit');
  await page
    .locator('.composer-choice--product img')
    .evaluateAll(async (images) => {
      await Promise.all(
        images.map((element) => {
          const img = element as HTMLImageElement;
          img.loading = 'eager';
          return img.decode();
        }),
      );
    });
  const cropped = await page
    .locator('.composer-choice--product img')
    .evaluateAll(
      (images) =>
        images.filter((image) => {
          const frame = image.parentElement!.getBoundingClientRect();
          const bounds = image.getBoundingClientRect();
          return (
            getComputedStyle(image).objectFit !== 'contain' ||
            bounds.top < frame.top - 1 ||
            bounds.bottom > frame.bottom + 1 ||
            bounds.left < frame.left - 1 ||
            bounds.right > frame.right + 1
          );
        }).length,
    );
  expect(cropped).toBe(0);
  await expectNoOverflow(page);
});

test('la saisie des ingrédients reste délimitée sans recevoir le focus', async ({
  page,
}) => {
  await beginYogurt(page);

  const input = page.getByRole('textbox', { name: 'Un autre goût ?' });
  await expect(input).not.toBeFocused();
  await expect(input).toHaveCSS('border-top-style', 'solid');
  await expect(input).not.toHaveCSS('border-top-width', '0px');
  await expect(input).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});
