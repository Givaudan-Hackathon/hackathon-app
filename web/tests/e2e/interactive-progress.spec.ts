import { expect, test, type Page } from '@playwright/test';
import type { ParcoursResponse } from '../../../api/src/contracts/parcours.ts';
import { expectNoOverflow, preparePilot } from '../composer-pilot.ts';

const aromas = [
  {
    id: 'mangue+fruit-de-la-passion',
    rang: 1,
    label: 'Mangue + fruit de la passion',
    aromes: ['mangue', 'fruit de la passion'],
    proximite: 'Très proche',
  },
  {
    id: 'mangue',
    rang: 2,
    label: 'Mangue',
    aromes: ['mangue'],
    proximite: 'Proche',
  },
  {
    id: 'mangue+vanille',
    rang: 3,
    label: 'Mangue + vanille',
    aromes: ['mangue', 'vanille'],
    proximite: 'Alternative',
  },
] as const;

const result: ParcoursResponse = {
  compris: {
    type_produit: 'yaourt',
    aromes: ['mangue', 'fruit de la passion'],
    contraintes: [],
  },
  nb_produits_etudies: 23,
  aromes: aromas.map((item) => ({
    ...item,
    aromes: [...item.aromes],
    description: 'Un profil fruité',
    explication: 'Piste issue de l’étude de marché',
    profil_sur_5: { Fruité: 4, Sucré: 3, Acidulé: 2 },
    usage: 'Convient aux yaourts',
    references: ['DEMO-025'],
    sans_reference: [],
    nb_produits_marche: 2,
  })),
  sans_resultat: false,
  remarques: [],
  version_modele: 'v2.3.0-parcours',
  attribution: 'Données ODbL.',
};

function progress(page: Page, phase: number) {
  return page
    .getByRole('navigation', { name: 'Étapes du parcours' })
    .getByRole('button', { name: new RegExp('^Étape ' + phase + ' sur 4') });
}

test('les étapes déjà visitées conservent les choix et les coordonnées', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const submissions: unknown[] = [];
  await page.route('**/api/parcours', async (route) => {
    submissions.push(route.request().postDataJSON());
    await route.fulfill({ json: result });
  });
  await preparePilot(page);
  await expectNoOverflow(page);
  for (const phase of [2, 3, 4]) {
    await expect(progress(page, phase)).toBeDisabled();
  }
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
  await expect(progress(page, 1)).toBeEnabled();
  await expect(progress(page, 3)).toBeDisabled();
  await expect(progress(page, 4)).toBeDisabled();
  await page
    .getByRole('radio', { name: 'Mangue + fruit de la passion', exact: true })
    .check();
  await expect(progress(page, 3)).toBeDisabled();
  await progress(page, 1).click();
  await expect(page.locator('[data-screen="recap"]')).toBeVisible();
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(
    page.getByRole('radio', {
      name: 'Mangue + fruit de la passion',
      exact: true,
    }),
  ).toBeChecked();
  expect(submissions).toHaveLength(1);
  await page
    .getByRole('button', { name: /^Demander un échantillon de/ })
    .click();
  await page.getByRole('radio', { name: 'Je prépare un lancement' }).check();
  await page.getByRole('radio', { name: '500 kg à 5 t', exact: true }).check();
  await page.getByRole('radio', { name: '200 à 300 €', exact: true }).check();
  await expect(progress(page, 4)).toBeDisabled();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  const email = page.getByRole('textbox', { name: /^E-mail/ });
  await email.fill('projet@example.com');
  await expect(progress(page, 1)).toBeEnabled();
  await expect(progress(page, 2)).toBeEnabled();
  await expect(progress(page, 3)).toBeEnabled();

  await progress(page, 1).click();
  await expect(page.locator('[data-screen="recap"]')).toBeVisible();
  await expect(progress(page, 4)).toBeEnabled();
  await progress(page, 2).click();
  await expect(
    page.getByRole('radio', {
      name: 'Mangue + fruit de la passion',
      exact: true,
    }),
  ).toBeChecked();
  await progress(page, 3).click();
  await expect(
    page.getByRole('radio', { name: 'Je prépare un lancement' }),
  ).toBeChecked();
  await expect(
    page.getByRole('radio', { name: '500 kg à 5 t', exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole('radio', { name: '200 à 300 €', exact: true }),
  ).toBeChecked();
  await progress(page, 4).click();
  await expect(email).toHaveValue('projet@example.com');
  await page.getByRole('button', { name: 'Simuler ma demande' }).click();
  await expect(page.locator('[data-screen="confirmation"]')).toBeVisible();
  await progress(page, 2).click();
  await progress(page, 4).click();
  await expect(page.locator('[data-screen="confirmation"]')).toBeVisible();
  await progress(page, 4).click();
  await expect(email).toHaveValue('projet@example.com');
  await email.fill('autre.projet@example.com');
  await progress(page, 3).click();
  await progress(page, 4).click();
  await expect(page.locator('[data-screen="coordonnees"]')).toBeVisible();
  await expect(email).toHaveValue('autre.projet@example.com');
  expect(submissions).toHaveLength(1);

  await progress(page, 1).click();
  await page.getByRole('button', { name: /Modifier le goût/ }).click();
  await expect(progress(page, 4)).toBeDisabled();
  await page.getByRole('button', { name: /Annuler/ }).click();
  await expect(progress(page, 4)).toBeEnabled();

  // L'ambiance est purement visuelle, absente de ParcoursRequest.
  await page.getByRole('button', { name: /Modifier l’envie/ }).click();
  await page.getByRole('button', { name: /^Fraîcheur du jardin/ }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(progress(page, 4)).toBeEnabled();
  expect(submissions).toHaveLength(1);

  await page
    .getByRole('textbox', { name: /^Contraintes supplémentaires/ })
    .fill('Sans colorants');
  for (const phase of [2, 3, 4]) {
    await expect(progress(page, phase)).toBeDisabled();
  }
  await page
    .getByRole('textbox', { name: /^Contraintes supplémentaires/ })
    .press('Tab');
  await page.evaluate(() => {
    window.location.hash = '#confirmation';
  });
  await expect(page).toHaveURL(/#recap$/);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(
    expect.objectContaining({ desc: 'Sans colorants' }),
  );
  await expect(
    page.getByRole('radio', {
      name: 'Mangue + fruit de la passion',
      exact: true,
    }),
  ).not.toBeChecked();
  await expect(progress(page, 4)).toBeDisabled();
  await page.getByRole('radio', { name: 'Mangue', exact: true }).check();
  await progress(page, 3).click();
  await expect(
    page.getByRole('radio', { name: 'Je prépare un lancement' }),
  ).toBeChecked();
  await progress(page, 4).click();
  await expect(email).toHaveValue('autre.projet@example.com');
  await expect(
    page
      .getByRole('region', { name: 'Récapitulatif de la demande' })
      .getByRole('heading', { name: 'Mangue', exact: true }),
  ).toBeVisible();
  await expectNoOverflow(page);
});

test('la demande expert reste accessible après consultation des arômes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours', (route) =>
    route.fulfill({ json: result }),
  );
  await preparePilot(page);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await page.getByRole('radio', { name: 'Mangue', exact: true }).check();
  await page.getByRole('button', { name: 'Aucun ne me convient' }).click();
  await page
    .getByRole('button', { name: 'Parler de mon projet à un expert' })
    .click();
  await page.getByRole('radio', { name: 'Je prépare un lancement' }).check();
  await page.getByRole('radio', { name: '500 kg à 5 t', exact: true }).check();
  await page.getByRole('radio', { name: '200 à 300 €', exact: true }).check();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Demandez à être contacté' }),
  ).toBeVisible();
  const email = page.getByRole('textbox', { name: /^E-mail/ });
  await email.fill('expert@example.com');
  await progress(page, 2).click();
  await expect(
    page.getByRole('radio', { name: 'Mangue', exact: true }),
  ).not.toBeChecked();
  await progress(page, 4).click();
  await expect(
    page.getByRole('heading', { name: 'Demandez à être contacté' }),
  ).toBeVisible();
  await expect(email).toHaveValue('expert@example.com');
  await progress(page, 2).click();
  await page.getByRole('radio', { name: 'Mangue', exact: true }).check();
  await progress(page, 4).click();
  await expect(
    page.getByRole('heading', { name: 'Demandez votre échantillon' }),
  ).toBeVisible();
  await expect(email).toHaveValue('expert@example.com');
  await expectNoOverflow(page);
});
