import { expect, test } from '@playwright/test';
import type { ParcoursResponse } from '../../../api/src/contracts/parcours.ts';
import {
  beginYogurt,
  completeSample,
  expectNoOverflow,
  openYogurtAmbiances,
  preparePilot,
} from '../composer-pilot.ts';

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

test('l’illustration d’accueil occupe la scène sur téléphone', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Le cadrage vertical concerne les téléphones.');
  await page.goto('/');

  const media = page.locator('.composer-home-visual canvas[data-drawn]');
  await expect(media).toBeVisible();
  await expect(media).toHaveCSS('object-fit', 'cover');

  const area = await media.evaluate((canvas) => {
    const { width, height } = canvas.getBoundingClientRect();
    return {
      widthRatio: width / window.innerWidth,
      heightRatio: height / window.innerHeight,
    };
  });

  expect(area.widthRatio).toBeGreaterThan(0.95);
  expect(area.heightRatio).toBeGreaterThan(0.45);
  await expectNoOverflow(page);
});

test('la molette parcourt les cartes et libère la page au bord', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'La molette concerne le parcours avec souris.');
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/#produit');

  const cards = page.locator('.composer-products-row .composer-choice-row');
  await cards.hover();
  await page.mouse.wheel(0, 180);
  await expect
    .poll(() => cards.evaluate((row) => row.scrollLeft))
    .toBeGreaterThan(0);

  const scrollAllowedAtEdge = await cards.evaluate((row) => {
    row.scrollLeft = row.scrollWidth;
    return row.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true }),
    );
  });
  expect(scrollAllowedAtEdge).toBe(true);
});

test('parcours animé, résultats structurés et fiche Coordonnées fusionnée', async ({
  page,
}) => {
  const submitted: unknown[] = [];
  await page.route('**/api/parcours', async (route) => {
    submitted.push(route.request().postDataJSON());
    await route.fulfill({ json: result });
  });
  await preparePilot(page);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(
    page.getByRole('heading', {
      name: /^Voici 3 arômes.*mangue.*fruit de la passion/i,
    }),
  ).toBeVisible();
  await expectNoOverflow(page);
  await completeSample(page);
  await expectNoOverflow(page);
  expect(submitted).toEqual([
    expect.objectContaining({
      product: 'yaourt',
      fruits: ['mangue', 'fruit-de-la-passion'],
      q1: 'mure',
      q2: 'onctueux',
    }),
  ]);
  expect(Object.keys(submitted[0] as object).sort()).toEqual(
    ['product', 'fruits', 'tastes', 'q1', 'q2', 'sugar', 'desc'].sort(),
  );
});

test('le pot vidéo suit les choix et rembobine quand un fruit est retiré', async ({
  page,
}) => {
  await openYogurtAmbiances(page);

  const frame = page.locator('.composer-yogurt-base canvas');
  await expect(frame).toHaveAttribute('data-drawn', '62');
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await expect(frame).toHaveAttribute('data-drawn', '88');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  const mango = page.locator('[data-fruit-id="mangue"]');
  const passion = page.locator('[data-fruit-id="fruit-de-la-passion"]');
  await mango.click();
  await expect(frame).toHaveAttribute('data-drawn', '94');
  await passion.click();
  await expect(frame).toHaveAttribute('data-drawn', '124');
  await passion.click();
  await expect(frame).toHaveAttribute('data-drawn', '94');
  await passion.click();
  await expect(frame).toHaveAttribute('data-drawn', '124');

  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await expect(frame).toHaveAttribute('data-drawn', '160');
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await expect(frame).toHaveAttribute('data-drawn', '196');
});

test('la scène d’un même parcours passe de l’animé au statique selon les ingrédients', async ({
  page,
}) => {
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(page.locator('[data-scene-mode="animated"]')).toBeVisible();
  const taste = page.getByRole('textbox', { name: 'Un autre goût ?' });
  await taste.fill('ananas, banane');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const scene = page.locator('[data-scene-mode="static"]');
  await expect(scene).toBeVisible();
  await expect(scene.locator('[data-fruit="mangue"]')).toBeVisible();
  await expect(scene.locator('[data-fruit="ananas"]')).toBeVisible();
  await expect(scene.locator('[data-fruit="banane"]')).toBeVisible();
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(scene.locator('[data-fruit="mangue"]')).toHaveCount(0);
  await expectNoOverflow(page);
});

test('une panne garde le récapitulatif et autorise une nouvelle recherche', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/parcours', async (route) => {
    requests++;
    if (requests === 1) {
      await route.fulfill({
        status: 503,
        json: { error: 'Le service est en cours de préparation.' },
      });
    } else {
      await route.fulfill({ json: { ...result, sans_resultat: true } });
    }
  });
  await preparePilot(page);
  const description = page.getByRole('textbox', {
    name: 'Votre produit et le goût recherché',
  });
  await description.fill('Sans colorant');
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Le service est en cours de préparation.',
  );
  await expect(description).toHaveValue('Sans colorant');
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(
    page.getByRole('heading', { name: /pas encore d’arôme assez proche/ }),
  ).toBeVisible();
  expect(requests).toBe(2);
});
