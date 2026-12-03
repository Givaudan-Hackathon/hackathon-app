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
      name: /^Découvrez 3 arômes.*mangue.*fruit de la passion/i,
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

  const base = page.locator('.composer-yogurt-base');
  const frame = base.locator('canvas');
  const sharp = base.locator('.composer-yogurt-still');
  const expectRest = async (target: number) => {
    await expect(frame).toHaveAttribute('data-drawn', String(target), {
      timeout: 12000,
    });
    await expect(base).toHaveAttribute('data-still-frame', String(target));
    await expect(sharp).toBeVisible();
    await expect(frame).toBeHidden();
    await expect(sharp).toHaveJSProperty('naturalWidth', 1003);
    await expect(sharp).toHaveJSProperty('naturalHeight', 1229);
  };
  await expectRest(61);
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await expectRest(61);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  const mango = page.locator('[data-fruit-id="mangue"]');
  const passion = page.locator('[data-fruit-id="fruit-de-la-passion"]');
  await mango.click();
  await expectRest(98);
  await passion.click();
  await expectRest(136);
  await passion.click();
  await expectRest(98);
  await passion.click();
  await expectRest(136);

  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await expectRest(176);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await expectRest(176);
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click();
  await expectRest(176);
});

test('la scène combine les ingrédients animés et statiques sans doublon', async ({
  page,
}) => {
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(page.locator('[data-scene-mode="animated"]')).toBeVisible();
  const taste = page.getByRole('textbox', { name: 'Un autre goût ?' });
  await taste.fill('ananas, banane');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const scene = page.locator('[data-scene-mode="animated"]');
  await expect(scene).toBeVisible();
  await expect(scene.locator('[data-fruit="mangue"]')).toHaveCount(0);
  await expect(scene.locator('[data-fruit="ananas"]')).toBeVisible();
  await expect(scene.locator('[data-fruit="banane"]')).toBeVisible();
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(page.locator('[data-scene-mode="static"]')).toBeVisible();
  await expect(
    page.locator('.composer-scene [data-fruit="mangue"]'),
  ).toHaveCount(0);
  await expectNoOverflow(page);
});

test('l’ananas et la banane restent illustrés autour du contenant sans vidéo', async ({
  page,
}) => {
  const clips: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/assets/composer/ingredients/'))
      clips.push(request.url());
  });
  await beginYogurt(page);
  await page
    .getByRole('textbox', { name: 'Un autre goût ?' })
    .fill('ananas, banane');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const scene = page.locator('[data-scene-mode="static"]');
  const pineapple = scene.locator('[data-fruit="ananas"]');
  const banana = scene.locator('[data-fruit="banane"]');
  const base = scene.locator('.composer-yogurt-base');
  await expect(pineapple).toBeVisible();
  await expect(banana).toBeVisible();
  await expect(base).toBeVisible();
  await expect(base).toHaveCSS('opacity', '1');
  await expect(
    page.locator('[data-ingredient-clip], [data-ingredient-clip-poster]'),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(pineapple).toBeVisible();
  await page.goBack();
  await expect(pineapple).toBeVisible();
  await page.locator('[data-fruit-id="ananas"]').click();
  await expect(pineapple).toHaveCount(0);
  await expect(banana).toBeVisible();
  expect(clips).toEqual([]);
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
  await expect(page.locator('[data-fruit="ananas"]')).toBeVisible();
  await expect(page.locator('[data-fruit="banane"]')).toBeVisible();
  await expect(
    page.locator('[data-ingredient-clip], [data-ingredient-clip-poster]'),
  ).toHaveCount(0);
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

test('le prompt reformulé reste unique après Choisir et après une correction du brief', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const submitted: unknown[] = [];
  await page.route('**/api/parcours', async (route) => {
    submitted.push(route.request().postDataJSON());
    await route.fulfill({ json: result });
  });
  await preparePilot(page);
  const search = page.getByRole('button', { name: 'Trouver mes arômes' });
  await search.click();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  const prompt = page.getByRole('textbox', { name: 'Votre demande' });
  const rewritten = (await prompt.inputValue()).replace(
    'Je souhaite une mangue',
    'Je veux aussi de la banane et une mangue',
  );
  await prompt.fill(rewritten);
  await search.click();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(prompt).toHaveValue(rewritten);
  // La modification du choix structuré change le texte généré, mais
  // ne doit ni effacer ni précéder une reformulation libre.
  await page.getByRole('button', { name: /Modifier le sucre/ }).click();
  await page.getByRole('button', { name: 'Sans sucre ajouté' }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await expect(prompt).toHaveValue(rewritten);
  await search.click();
  await page.getByRole('button', { name: 'Aucun ne me convient' }).click();
  await page
    .getByRole('textbox', { name: 'Contrainte à ajouter' })
    .fill('Sans colorant');
  await page
    .getByRole('button', { name: 'Relancer avec cette contrainte' })
    .click();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(prompt).toHaveValue(rewritten + ' Sans colorant');
  expect(submitted).toEqual([
    expect.objectContaining({ desc: null }),
    expect.objectContaining({ desc: rewritten }),
    expect.objectContaining({ desc: rewritten, sugar: 'sans' }),
    expect.objectContaining({
      desc: rewritten + ' Sans colorant',
      sugar: 'sans',
    }),
  ]);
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

test('les cartes de fin de parcours séparent le visuel des informations et restent lisibles en thème sombre', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.route('**/api/parcours', (route) =>
    route.fulfill({ json: result }),
  );
  await preparePilot(page);
  await page.getByRole('button', { name: /Modifier la texture/ }).click();
  await page.getByRole('button', { name: /^Ferme/ }).click();
  await page
    .getByRole('button', { name: 'Enregistrer la modification' })
    .click();
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await page
    .getByRole('radio', { name: 'Mangue + fruit de la passion', exact: true })
    .check();
  await page.getByRole('button', { name: /^Demander un échantillon/ }).click();

  if (!isMobile) {
    const project = page.locator('.composer-project-visual');
    const caption = project.locator('.composer-project-caption');
    await expect(caption).toContainText('Yaourt ferme');
    await expect(
      project.locator('.composer-scene-product[data-form="ferme"]'),
    ).toBeVisible();
    await expect(caption).toHaveCSS('color', 'rgb(255, 250, 243)');
    await expect(project.locator('[data-stage-word]')).toHaveCount(0);
    const title = await caption.boundingBox();
    const scene = await project.locator('.composer-scene').boundingBox();
    expect(title!.y + title!.height).toBeLessThanOrEqual(scene!.y + 1);
  }

  await page.getByRole('radio', { name: 'Je teste une recette' }).check();
  await page
    .getByRole('radio', { name: 'Moins de 500 kg', exact: true })
    .check();
  await page
    .getByRole('radio', { name: 'Moins de 200 €', exact: true })
    .check();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  const summary = page.getByRole('region', {
    name: 'Récapitulatif de la demande',
  });
  await expect(summary).toHaveCSS('color', 'rgb(247, 241, 232)');
  await expect(summary).toHaveCSS('background-color', 'rgb(31, 26, 21)');
  await expect(summary.locator('.composer-request-visual')).toHaveCSS(
    'color',
    'rgb(39, 27, 20)',
  );
  await expect(summary.locator('.composer-request-visual')).not.toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  await expect(summary.locator('.composer-request-details')).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  const image = summary.locator('[data-composition-art="mangue-passion"] img');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', /11-mangue-passion\.jpg$/);
  await expect(image).toHaveJSProperty('complete', true);
  await expect(summary.locator('[data-fruit]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Simuler ma demande' }).click();
  await expect(
    page.locator('.composer-done-stage [data-stage-word]'),
  ).toHaveCount(0);
  const restart = page.getByRole('button', {
    name: 'Faire une nouvelle recherche',
  });
  await expect(restart).toHaveCSS('color', 'rgb(247, 241, 232)');
  await restart.click();
  await expect(page.locator('[data-screen="accueil"]')).toBeVisible();
});

test('un produit personnalisé présente le titre au-dessus des visuels disponibles uniquement', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#produit');
  await page
    .getByRole('textbox', { name: 'Un autre produit ?' })
    .fill('Biscuit');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('[data-fruit-id="mangue"]').click();
  await page
    .getByRole('textbox', { name: 'Un autre goût ?' })
    .fill('réglisse, vanille');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const scene = page.locator('.composer-scene');
  const title = scene.locator('.composer-scene-product-title');
  const ingredients = scene.locator('.composer-scene-no-product-ingredients');
  await expect(title).toHaveText(/biscuit/i);
  await expect(scene.locator('.composer-scene-placeholder')).toHaveCount(0);
  await expect(scene.locator('[data-stage-word]')).toHaveCount(0);
  await expect(ingredients.locator('[data-fruit="mangue"] img')).toBeVisible();
  await expect(
    ingredients.locator('[data-fruit="vanille"] img'),
  ).toHaveAttribute('src', /vanille.*png/);
  await expect(ingredients.locator('[data-fruit="reglisse"]')).toHaveCount(0);
  await expect(scene.locator('.ingredient-fallback')).toHaveCount(0);
  expect((await title.boundingBox())!.y).toBeLessThan(
    (await ingredients.boundingBox())!.y,
  );
  await expectNoOverflow(page);
});

test('les deux textures ne créent pas de rail horizontal pendant leur animation d’entrée', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 860, height: 650 });
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  const row = page.getByRole('group', { name: 'Textures du yaourt' });
  await expect(row).toBeVisible();
  await expect(row).toHaveCSS('overflow-x', 'clip');
  await expect(row.getByRole('button')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: /Choix suivants, Textures/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Onctueux/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ferme/ })).toBeVisible();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await expect(page.getByRole('button', { name: /^Onctueux/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectNoOverflow(page);
});

test('la nuance parfumée et florale conserve le même identifiant Data', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let submitted: unknown;
  await page.route('**/api/parcours', (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ json: result });
  });
  await beginYogurt(page);
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  const floral = page.getByRole('button', { name: /^Parfumée et florale/ });
  await expect(
    page.getByRole('button', { name: 'Je ne sais pas' }),
  ).toBeVisible();
  await floral.click();
  await expect(page.locator('[data-screen=nuance]')).toBeVisible();
  await expect(floral).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Je ne sais pas' }),
  ).toHaveCount(0);
  await floral.click();
  await expect(
    page.getByRole('button', { name: 'Je ne sais pas' }),
  ).toBeVisible();
  await floral.click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Votre demande' }),
  ).toHaveValue(/mangue parfumée et florale/);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.locator('[data-screen=choisir]')).toBeVisible();
  expect(submitted).toEqual(
    expect.objectContaining({ q1: 'exotique', fruits: ['mangue'] }),
  );
});
