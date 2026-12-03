import { expect, type Page } from '@playwright/test';

export async function openYogurtAmbiances(page: Page, cache = false) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Commencer directement' }).click();
  if (cache)
    await page
      .getByRole('button', { name: 'Commencer la démonstration' })
      .click();
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Une envie pour votre yaourt ?' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Étapes du parcours' })
      .getByText(/Question 2 sur 4/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
}

export async function beginYogurt(page: Page, cache = false) {
  await openYogurtAmbiances(page, cache);
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
}

export async function preparePilot(page: Page, cache = false) {
  await beginYogurt(page, cache);
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click();
  await expect(
    page.getByRole('heading', { name: 'Voici votre yaourt' }),
  ).toBeVisible();
}

export async function completeSample(
  page: Page,
  aromaName = 'Mangue + fruit de la passion',
) {
  await page.getByRole('radio', { name: aromaName, exact: true }).check();
  await page.getByRole('button', { name: /^Demander un échantillon/ }).click();
  await page.getByRole('radio', { name: 'Je prépare un lancement' }).check();
  await page.getByRole('radio', { name: '500 kg à 5 t', exact: true }).check();
  await page.getByRole('radio', { name: '200 à 300 €', exact: true }).check();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Demandez votre échantillon' }),
  ).toBeVisible();
  const summary = page.getByRole('region', {
    name: 'Récapitulatif de la demande',
  });
  await expect(
    summary.getByRole('heading', {
      name: aromaName,
      exact: true,
    }),
  ).toHaveCount(1);
  await expect(
    summary.getByText('Pour votre yaourt', { exact: true }),
  ).toBeVisible();
  await expect(summary.getByText(/budget arôme.*200 à 300/i)).toBeVisible();
  await expect(
    summary.getByRole('heading', { name: 'Votre projet', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Simuler ma demande' }).click();
  await expect(
    page.getByRole('heading', { name: 'Demande simulée' }),
  ).toBeVisible();
}

export async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

export async function appendPrompt(page: Page, precision: string) {
  const prompt = page.getByRole('textbox', { name: 'Votre demande' });
  await prompt.fill((await prompt.inputValue()) + '\n\n' + precision);
  return prompt;
}
