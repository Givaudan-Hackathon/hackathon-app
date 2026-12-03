import { expect, test } from '@playwright/test';
import {
  appendPrompt,
  beginYogurt,
  expectNoOverflow,
  preparePilot,
} from '../composer-pilot.ts';

test('le récapitulatif rédige la demande à partir des choix et la met à jour', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparePilot(page);

  const prompt = page.getByRole('textbox', { name: 'Votre demande' });
  await expect(page.locator('[data-screen="recap"] textarea')).toHaveCount(1);
  await expect(prompt).toHaveValue(/je prépare un yaourt/i);
  await expect(prompt).toHaveValue(/mangue et fruit de la passion/i);
  await expect(prompt).toHaveValue(/Exotique/);
  await expect(prompt).toHaveValue(/mûre et juteuse/);
  await expect(prompt).toHaveValue(/onctueuse/);
  await appendPrompt(page, 'Sans colorant');
  await expect(prompt).toHaveValue(/Sans colorant$/);

  await page.getByRole('button', { name: /Modifier le goût/ }).click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(prompt).not.toHaveValue(/fruit de la passion/i);

  await page.getByRole('button', { name: /Modifier le sucre/ }).click();
  await page.getByRole('button', { name: 'Sans sucre ajouté' }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(prompt).toHaveValue(/sans sucre ajouté/);
  await expect(prompt).toHaveValue(/Sans colorant$/);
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

test('un conseil de saisie du prompt apparaît après six secondes et reste quatre secondes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparePilot(page);
  const tip = page.locator('.composer-recap-tip');
  await expect(tip).toHaveCount(0);
  await page.waitForTimeout(4500);
  await expect(tip).toHaveCount(0);
  await expect(tip).toContainText('sans colorant', { timeout: 3000 });
  await page.waitForTimeout(2500);
  await expect(tip).toHaveCount(1);
  await expect(tip).toHaveCount(0, { timeout: 3000 });
  await expect(
    page.getByRole('textbox', { name: 'Votre demande' }),
  ).not.toBeFocused();
});

test('le conseil et le bouton de recherche restent proches sur le récapitulatif', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparePilot(page);

  const note = page.locator('.composer-recap-actions .composer-privacy-note');
  const button = page.getByRole('button', { name: 'Trouver mes arômes' });
  await expect(note).toBeVisible();
  await expect(button).toBeEnabled();
  const noteBounds = (await note.boundingBox())!;
  const buttonBounds = (await button.boundingBox())!;

  if (page.viewportSize()!.width > 720) {
    expect(
      buttonBounds.x - (noteBounds.x + noteBounds.width),
    ).toBeGreaterThanOrEqual(0);
    expect(
      buttonBounds.x - (noteBounds.x + noteBounds.width),
    ).toBeLessThanOrEqual(40);
  } else {
    expect(buttonBounds.y).toBeGreaterThanOrEqual(
      noteBounds.y + noteBounds.height,
    );
    expect(
      buttonBounds.y - (noteBounds.y + noteBounds.height),
    ).toBeLessThanOrEqual(20);
  }

  await expectNoOverflow(page);
});
