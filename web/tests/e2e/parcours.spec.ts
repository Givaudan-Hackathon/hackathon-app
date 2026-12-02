import { expect, test } from '@playwright/test';
import type { ParcoursResponse } from '../../../api/src/contracts/parcours.ts';
import {
  appendPrompt,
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
  await page.goBack();
  await expect(page.locator('[data-screen="coordonnees"]')).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-screen="confirmation"]')).toBeVisible();
  expect(submitted).toEqual([
    expect.objectContaining({
      product: 'yaourt',
      fruits: ['mangue', 'fruit-de-la-passion'],
      q1: 'mure',
      q2: 'onctueux',
      desc: null,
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
  await expect(scene.locator('[data-fruit="ananas"]')).toHaveCount(0);
  await expect(scene.locator('[data-fruit="banane"]')).toBeVisible();
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(scene.locator('[data-fruit="mangue"]')).toHaveCount(0);
  await expectNoOverflow(page);
});

test('l’ananas conserve sa vidéo et la banane s’affiche à côté du contenant', async ({
  page,
}) => {
  const videos: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('.webm')) videos.push(request.url());
  });
  await page.addInitScript(() => {
    document.addEventListener(
      'timeupdate',
      ({ target }) => {
        if (
          !(target instanceof HTMLVideoElement) ||
          !target.dataset.decoded ||
          target.currentTime < 0.1 ||
          target.dataset.observed
        )
          return;
        const fruit = target.closest<HTMLElement>('[data-ingredient-clip]')
          ?.dataset.ingredientClip;
        if (!fruit) return;
        target.dataset.observed = 'true';
        const documentData = document.documentElement.dataset;
        documentData.playedIngredients = [documentData.playedIngredients, fruit]
          .filter(Boolean)
          .join(',');
      },
      true,
    );
  });

  await beginYogurt(page);
  await page
    .getByRole('textbox', { name: 'Un autre goût ?' })
    .fill('ananas, banane');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-played-ingredients',
    'ananas',
    { timeout: 10_000 },
  );
  await expect(page.locator('[data-ingredient-clip]')).toHaveCount(0);
  await expect(page.locator('[data-fruit="ananas"]')).toHaveCount(0);
  await expect(page.locator('[data-fruit="banane"]')).toBeVisible();
  await expect(page.locator('[data-ingredient-clip="banane"]')).toHaveCount(0);
  expect(videos.some((url) => url.endsWith('/banane.webm'))).toBe(false);
  await expect(page.locator('[data-fruit-id="ananas"]')).toBeVisible();
  await expect(page.locator('[data-fruit-id="banane"]')).toBeVisible();
  const poster = page.locator('[data-ingredient-clip-poster="ananas"]');
  const base = page.locator('.composer-yogurt-base');
  await expect(poster).toHaveAttribute('data-ready', 'true');
  await expect(base).toHaveCSS('opacity', '0');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(poster).toHaveAttribute('data-ready', 'true');
  await page.goBack();
  await expect(poster).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-fruit-id="ananas"]').click();
  await expect(poster).toHaveCount(0);
  await expect(base).toHaveCSS('opacity', '1');
});

test('continuer reste accessible sans défiler à l’étape Goût sur ordinateur', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Ce contrôle concerne les écrans d’ordinateur.');

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await beginYogurt(page);
    await page.locator('[data-fruit-id="mangue"]').click();
    await page
      .getByRole('textbox', { name: 'Un autre goût ?' })
      .fill('ananas, banane, fraise, citron vert, menthe');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(
      page.getByRole('button', { name: 'Continuer', exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expectNoOverflow(page);
  }
});

test('le mouvement réduit conserve le repli des goûts sans prise finale', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await beginYogurt(page);
  await page
    .getByRole('textbox', { name: 'Un autre goût ?' })
    .fill('ananas, banane');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(
    page.locator('[data-ingredient-clip-poster="ananas"]'),
  ).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-fruit="ananas"]')).toHaveCount(0);
  await expect(page.locator('[data-fruit="banane"]')).toBeVisible();
  await expect(page.locator('[data-ingredient-clip]')).toHaveCount(0);
});
test('les choix du récapitulatif se corrigent sur place en gardant les contraintes', async ({
  page,
}) => {
  const submitted: unknown[] = [];
  await page.route('**/api/parcours', async (route) => {
    submitted.push(route.request().postDataJSON());
    await route.fulfill({ json: result });
  });
  await preparePilot(page);
  const constraints = page.getByRole('textbox', {
    name: 'Votre demande',
  });
  await appendPrompt(page, 'Sans colorant');
  const editTaste = page.getByRole('button', { name: /Modifier le goût/ });
  const passion = page.locator('[data-fruit-id="fruit-de-la-passion"]');
  await editTaste.click();
  await passion.click();
  await page.getByRole('button', { name: 'Annuler la modification' }).click();
  await expect(editTaste).toContainText('Fruit de la passion');
  await expect(editTaste).toBeFocused();

  await editTaste.click();
  await passion.click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(editTaste).not.toContainText('Fruit de la passion');
  await expect(constraints).toHaveValue(/Sans colorant$/);

  const editSugar = page.getByRole('button', { name: /Modifier le sucre/ });
  await editSugar.click();
  await expect(page.locator('[data-edit-field="sucre"]')).toBeFocused();
  await page.getByRole('button', { name: 'Sans sucre ajouté' }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(editSugar).toContainText('Sans sucre ajouté');
  await expect(constraints).toHaveValue(/Sans colorant$/);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
  expect(submitted).toEqual([
    expect.objectContaining({
      fruits: ['mangue'],
      q1: 'mure',
      q2: 'onctueux',
      sugar: 'sans',
      desc: 'Sans colorant',
    }),
  ]);

  await page.getByRole('button', { name: 'Modifier Onctueux' }).click();
  await page.getByRole('button', { name: 'Annuler la modification' }).click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
});

test('la contrainte saisie dans Ajuster résiste à un échec', async ({
  page,
}) => {
  const submitted: unknown[] = [];
  await page.route('**/api/parcours', async (route) => {
    submitted.push(route.request().postDataJSON());
    if (submitted.length === 2) {
      await route.fulfill({
        status: 503,
        json: { error: 'Le service est en cours de préparation.' },
      });
    } else {
      await route.fulfill({ json: result });
    }
  });
  await preparePilot(page);
  await appendPrompt(page, 'Bio');
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await page.getByRole('button', { name: 'Aucun ne me convient' }).click();
  const extra = page.getByRole('textbox');
  await extra.fill('Sans colorant');
  const submit = page.getByRole('button', {
    name: 'Relancer avec cette contrainte',
  });
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Le service est en cours de préparation.',
  );
  await expect(extra).toHaveValue('Sans colorant');
  await submit.click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
  expect(submitted).toEqual([
    expect.objectContaining({ desc: 'Bio' }),
    expect.objectContaining({ desc: 'Bio Sans colorant' }),
    expect.objectContaining({ desc: 'Bio Sans colorant' }),
  ]);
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
    name: 'Votre demande',
  });
  await appendPrompt(page, 'Sans colorant');
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Le service est en cours de préparation.',
  );
  await expect(description).toHaveValue(/Sans colorant$/);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(
    page.getByRole('heading', { name: /pas encore d’arôme assez proche/ }),
  ).toBeVisible();
  expect(requests).toBe(2);
});
