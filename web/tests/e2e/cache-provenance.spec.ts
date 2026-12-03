import { expect, test } from '@playwright/test';
import type { ParcoursResponse } from '../../../api/src/contracts/parcours.ts';
import { expectNoOverflow, preparePilot } from '../composer-pilot.ts';

const fixture: ParcoursResponse = {
  compris: {
    type_produit: 'yaourt',
    aromes: ['mangue'],
    contraintes: [],
  },
  nb_produits_etudies: 23,
  aromes: (
    [
      ['mangue', 'Mangue', 1, 'Très proche'],
      ['mangue+vanille', 'Mangue + vanille', 2, 'Proche'],
      ['mangue+cranberry', 'Mangue + cranberry', 3, 'Alternative'],
    ] as const
  ).map(([id, label, rang, proximite]) => ({
    id,
    label,
    rang,
    proximite,
    aromes: id.split('+'),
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

const version = 'test-cache-v1';
const choix_recommandes = [
  'Yaourt',
  'Exotique',
  'Mangue puis fruit de la passion',
  'Mûre et juteuse',
  'Onctueux',
];

test('une réponse partielle conserve un titre exact sans l’encadré', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours', (route) =>
    route.fulfill({
      json: {
        ...fixture,
        provenance: 'cache',
        cache: {
          statut: 'partiel',
          version,
          champs_ignores: ['fruits', 'q1', 'q2'],
          choix_recommandes,
        },
      },
    }),
  );
  await preparePilot(page);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();

  const notice = page.getByRole('complementary', {
    name: 'Origine des recommandations',
  });
  await expect(notice).toHaveCount(0);
  const source = page.getByText('Recommandations précalculées.', {
    exact: true,
  });
  await expect(source).toBeVisible();
  await expect(page.locator('.composer-cache-guide')).toHaveCount(0);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText(/^Découvrez 3 arômes.*mangue$/i);
  await expect(title).not.toContainText(/passion/i);
  const cranberry = page.locator('.composer-recommendation').filter({
    has: page.getByRole('heading', { name: 'Mangue + cranberry', exact: true }),
  });
  await expect(
    cranberry.locator('.composer-recommendation-secondary-image'),
  ).toHaveAttribute('src', /canneberge/);
  const cards = page.locator('.composer-recommendation-grid');
  expect((await source.boundingBox())!.y).toBeLessThan(
    (await cards.boundingBox())!.y,
  );

  await expect(
    page.getByText('Vos choix de composition (cliquez pour modifier)'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: /^Modifier Mangue et fruit de la passion$/i })
    .click();
  for (const fruit of ['mangue', 'fruit-de-la-passion']) {
    await expect(page.locator(`[data-fruit-id="${fruit}"]`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  }

  await page.getByRole('button', { name: /Annuler/ }).click();
  await expect(source).toBeVisible();
  await page.getByRole('button', { name: 'Aucun ne me convient' }).click();
  await expect(
    page.getByText(/Seules les demandes précalculées sont disponibles/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux arômes' }).click();
  await page.getByRole('radio', { name: 'Mangue', exact: true }).check();
  await page
    .getByRole('button', { name: /^Demander un échantillon de/ })
    .click();
  await expect(page.locator('[data-screen="projet"]')).toBeVisible();
  await expectNoOverflow(page);
});

test('une demande non couverte ne présente pas de résultat de marché fictif', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours', (route) =>
    route.fulfill({
      json: {
        ...fixture,
        compris: {
          type_produit: 'yaourt',
          aromes: ['mangue', 'fruit de la passion'],
          contraintes: [],
        },
        nb_produits_etudies: 0,
        aromes: [],
        sans_resultat: true,
        provenance: 'cache',
        cache: {
          statut: 'absent',
          version,
          champs_ignores: [],
          choix_recommandes,
        },
        attribution: 'Aucune réponse précalculée pour cette demande.',
      },
    }),
  );
  await preparePilot(page);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();

  await expect(page.locator('[data-screen="sans-resultat"]')).toBeVisible();
  const heading = page.getByRole('heading', {
    name: 'Cette composition n’est pas encore couverte par la démonstration',
  });
  await expect(heading).toBeInViewport();
  await expect(
    page.getByRole('complementary', { name: 'Origine des recommandations' }),
  ).toContainText(
    'ne permet pas de conclure sur les arômes disponibles sur le marché',
  );
  await expect(page.locator('.composer-cache-guide ol > li')).toHaveText(
    choix_recommandes,
  );
  await expect(page.locator('.composer-recommendation')).toHaveCount(0);
  await expect(page.getByText(/pas encore d’arôme assez proche/)).toHaveCount(
    0,
  );

  await page.getByRole('button', { name: 'Modifier mes choix' }).click();
  await expect(page.locator('[data-screen="recap"]')).toBeVisible();
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(heading).toBeVisible();
  await page
    .getByRole('button', { name: /Être contacté par un expert/ })
    .click();
  await expect(page.locator('[data-screen="projet"]')).toBeVisible();
  await expectNoOverflow(page);
});

for (const provenance of ['cache', 'direct'] as const) {
  test(`une réponse ${provenance === 'cache' ? 'exacte du cache' : 'calculée à la demande'} indique son origine`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/parcours', (route) =>
      route.fulfill({
        json: {
          ...fixture,
          compris: {
            ...fixture.compris,
            aromes: ['mangue', 'fruit de la passion'],
          },
          provenance,
          ...(provenance === 'cache'
            ? { cache: { statut: 'exact', version, champs_ignores: [] } }
            : {}),
        },
      }),
    );
    await preparePilot(page);
    await page.getByRole('button', { name: 'Trouver mes arômes' }).click();

    await expect(
      page.getByText(
        provenance === 'cache'
          ? 'Recommandations précalculées correspondant à vos choix.'
          : 'Recommandations calculées pour cette recherche.',
        { exact: true },
      ),
    ).toBeInViewport();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      /mangue.*fruit de la passion/i,
    );
    await expect(page.locator('.composer-recommendation')).toHaveCount(3);
    await expect(page.locator('.composer-recommendation-price')).toHaveCount(3);
    await expect(
      page.locator('.composer-recommendation-price').first(),
    ).toContainText('2,25 centimes');
    await expect(
      page.locator('.composer-recommendation-price').first(),
    ).toContainText('prix non contractuels');
    await expect(page.getByText(/Correspondance partielle/)).toHaveCount(0);
    await expect(page.locator('.composer-cache-guide')).toHaveCount(0);
    await expectNoOverflow(page);
  });
}

test('le guide est réservé à l’entrée du parcours cache sans encadré dans les résultats', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours/config', (route) =>
    route.fulfill({
      json: {
        mode: 'cache',
        choix_recommandes,
        fruits_recommandes: ['mangue', 'fruit-de-la-passion'],
      },
    }),
  );
  await page.route('**/api/parcours', (route) => {
    expect(route.request().postDataJSON().fruits).toEqual([
      'mangue',
      'fruit-de-la-passion',
    ]);
    return route.fulfill({
      json: {
        ...fixture,
        provenance: 'cache',
        cache: {
          statut: 'partiel',
          version,
          champs_ignores: ['fruits'],
          choix_recommandes,
        },
      },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Commencer directement' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Bienvenue dans notre version de démonstration',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('ol li')).toHaveText(choix_recommandes);
  await dialog
    .getByRole('button', { name: 'Commencer la démonstration' })
    .click();
  await expect(dialog).not.toBeVisible();
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await expect(page.locator('[data-fruit-id]')).toHaveCount(2);
  await expect(page.locator('[data-fruit-id="mangue"]')).toBeVisible();
  await expect(
    page.locator('[data-fruit-id="fruit-de-la-passion"]'),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Un autre goût ?' }),
  ).toHaveCount(0);
  await expect(page.locator('.composer-fruit-chip small')).toHaveCount(0);
  await expect(page.locator('[data-fruit-id]').first()).toHaveAttribute(
    'data-fruit-id',
    'mangue',
  );
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(page.locator('.composer-yogurt-base')).toHaveAttribute(
    'data-still-frame',
    '98',
  );
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await expect(page.locator('.composer-yogurt-base')).toHaveAttribute(
    'data-still-frame',
    '136',
  );
  await expect(page.locator('.composer-scene [data-fruit]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click();
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  const notice = page.getByRole('complementary', {
    name: 'Origine des recommandations',
  });
  await expect(notice).toHaveCount(0);
  await expect(
    page.getByText('Recommandations précalculées.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.composer-cache-guide')).toHaveCount(0);
  const prices = page.locator('.composer-recommendation-price');
  await expect(prices).toHaveCount(3);
  await expect(prices.nth(0)).toContainText('2,25 centimes');
  await expect(prices.nth(0)).toContainText('chiffres fictifs');
  await expect(prices.nth(0)).toContainText('prix non contractuels');
});

test('la passion seule garde une place latérale sans chevaucher le yaourt en format portrait', async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    'Les différentes largeurs sont déjà vérifiées dans ce test.',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours/config', (route) =>
    route.fulfill({
      json: {
        mode: 'cache',
        choix_recommandes,
        fruits_recommandes: ['mangue', 'fruit-de-la-passion'],
      },
    }),
  );
  await page.setViewportSize({ width: 854, height: 1160 });
  await page.goto('/#produit');
  await page
    .getByRole('button', { name: 'Commencer la démonstration' })
    .click();
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();

  const focus = page.locator('.composer-stage-slot .composer-scene-focus');
  const pot = focus.locator('.composer-yogurt');
  const passion = focus.locator('.composer-yogurt-passion-aside');
  await expect(passion).toBeVisible();
  await expect(pot.locator('.composer-yogurt-base')).toHaveAttribute(
    'data-still-frame',
    '61',
  );
  for (const viewport of [
    { width: 854, height: 1160 },
    { width: 768, height: 1024 },
    { width: 360, height: 800 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const stageBox = (await focus.boundingBox())!;
    const potBox = (await pot.boundingBox())!;
    const fruitBox = (await passion.boundingBox())!;
    expect(potBox.width).toBeLessThanOrEqual(stageBox.width * 0.47);
    expect(fruitBox.width).toBeGreaterThanOrEqual(potBox.width * 0.38);
    expect(fruitBox.x).toBeGreaterThanOrEqual(stageBox.x + 2);
    expect(fruitBox.x + fruitBox.width).toBeLessThan(potBox.x - 3);
    if (viewport.width >= 721) {
      await expect(
        page.getByRole('button', { name: 'Continuer', exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
    await expectNoOverflow(page);
  }
  await page.setViewportSize({ width: 854, height: 1160 });
  const before = (await pot.boundingBox())!;
  await page.locator('[data-fruit-id="mangue"]').click();
  await expect(passion).toHaveCount(0);
  await expect(pot.locator('.composer-yogurt-base')).toHaveAttribute(
    'data-still-frame',
    '136',
  );
  const after = (await pot.boundingBox())!;
  expect(Math.abs(before.width - after.width)).toBeLessThan(4);
  expect(Math.abs(before.x - after.x)).toBeLessThan(4);
});

for (const source of ['direct', 'exact', 'partiel'] as const) {
  test(`les noms précis et marqueurs V2.4 respectent la provenance ${source}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const names = [
      'Mangue Alphonso',
      'Mangue Alphonso + Vanille',
      'Mangue Alphonso + Canneberge',
    ];
    await page.route('**/api/parcours', (route) =>
      route.fulfill({
        json: {
          ...fixture,
          version_modele: 'v2.4.0-parcours',
          profil_demande: { Fruité: 4, Sucré: null, Acidulé: 2 },
          profil_demande_statut: 'indicatif',
          aromes: fixture.aromes.map((arome, i) => ({
            ...arome,
            nom_arome: names[i],
            conseil_utilisation: 'Convient aux yaourts',
            conseil_detail: null,
            profil_sur_5_statut: i === 2 ? 'indisponible' : 'fictif',
            profil_sur_5: i === 2 ? null : arome.profil_sur_5,
            prix_euro_kg: null,
            dosage_pct: null,
            prix_dosage_statut: 'indisponible',
          })),
          provenance: source === 'direct' ? 'direct' : 'cache',
          ...(source === 'direct'
            ? {}
            : {
                cache: {
                  statut: source,
                  version,
                  champs_ignores: source === 'exact' ? [] : ['q1'],
                },
              }),
        },
      }),
    );
    await preparePilot(page);
    await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
    const cards = page.locator('.composer-recommendation');
    await expect(cards.getByRole('heading', { level: 2 })).toHaveText(names);
    const first = cards.first();
    await expect(first.locator('[data-demand-score]')).toHaveCount(
      source === 'partiel' ? 0 : 2,
    );
    if (source !== 'partiel') {
      await expect(first.locator('[data-demand-score="4"]')).toBeVisible();
      await expect(first.locator('[data-demand-score="2"]')).toBeVisible();
      await expect(
        first.getByText('Trait vertical : votre demande (indicatif)'),
      ).toBeVisible();
    }
    await expect(cards.nth(2).locator('[data-demand-score]')).toHaveCount(0);
    await expect(cards.nth(2)).toContainText('Profil de goût à définir');
    await expect(first.locator('.composer-recommendation-price')).toContainText(
      'prix non contractuels',
    );
    await expect(
      page.getByText('Convient aux yaourts', { exact: true }),
    ).toHaveCount(0);
    await page.getByRole('radio', { name: names[0], exact: true }).check();
    await expect(
      page.getByRole('button', {
        name: `Demander un échantillon de « ${names[0]} »`,
      }),
    ).toBeVisible();
    await expectNoOverflow(page);
  });
}

test('le premier goût sélectionné reste le principal même dans le cache', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours/config', (route) =>
    route.fulfill({
      json: {
        mode: 'cache',
        choix_recommandes,
        fruits_recommandes: ['mangue', 'fruit-de-la-passion'],
      },
    }),
  );
  let submitted: unknown;
  await page.route('**/api/parcours', (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      json: {
        ...fixture,
        provenance: 'cache',
        cache: { statut: 'exact', version, champs_ignores: [] },
      },
    });
  });
  await page.goto('/#produit');
  await page
    .getByRole('button', { name: 'Commencer la démonstration' })
    .click();
  await page
    .locator('.composer-choice--product')
    .filter({ has: page.getByText('Yaourt', { exact: true }) })
    .click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Exotique/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('[data-fruit-id="fruit-de-la-passion"]').click();
  await page.locator('[data-fruit-id="mangue"]').click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Mûre et juteuse/ }).click();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: /^Onctueux/ }).click();
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click();
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(page.locator('[data-screen="choisir"]')).toBeVisible();
  expect(submitted).toEqual(
    expect.objectContaining({ fruits: ['fruit-de-la-passion', 'mangue'] }),
  );
});

test('les prix fictifs s’affichent en mode direct avec ou sans valeurs Data', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours/config', (route) =>
    route.fulfill({ json: { mode: 'direct' } }),
  );
  await page.route('**/api/parcours', (route) =>
    route.fulfill({
      json: {
        ...fixture,
        provenance: 'direct',
        aromes: fixture.aromes.map((arome, index) => ({
          ...arome,
          prix_euro_kg: index === 0 ? 80 : null,
          dosage_pct: index === 0 ? 0.3 : null,
          prix_dosage_statut: index === 0 ? 'fictif' : 'indisponible',
        })),
      },
    }),
  );
  if (!isMobile) await page.setViewportSize({ width: 900, height: 650 });
  await preparePilot(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const privacy = page.getByText(
    'Votre description et vos choix servent à vous proposer des arômes adaptés à votre projet.',
  );
  const search = page.getByRole('button', { name: 'Trouver mes arômes' });
  if (!isMobile)
    expect((await privacy.boundingBox())!.x).toBeLessThan(
      (await search.boundingBox())!.x,
    );
  await search.click();
  const price = page.locator('.composer-recommendation-price');
  await expect(price).toHaveCount(3);
  await expect(price.nth(0)).toContainText('3 centimes');
  await expect(price.nth(0)).toContainText(/240,00.*par tonne de yaourt/);
  await expect(price.nth(1)).toContainText('1,6 centimes');
  await expect(price.nth(1)).toContainText('prix non contractuels');
  await expect(price.nth(2)).toContainText('1,15 centimes');
  for (const block of await price.all()) {
    await expect(block).toContainText('chiffres fictifs');
  }
  await expect(page.getByText('Repère marché', { exact: false })).toHaveCount(
    0,
  );
  await expect(
    page.getByText('Convient aux yaourts', { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('radio', { name: 'Mangue', exact: true }).check();
  await page
    .getByRole('button', { name: /^Demander un échantillon de/ })
    .click();
  const next = page.getByRole('button', { name: 'Continuer', exact: true });
  if (!isMobile) await expect(next).toBeInViewport();
  await page.getByRole('radio', { name: 'Je teste une recette' }).check();
  await page
    .getByRole('radio', { name: 'Moins de 500 kg', exact: true })
    .check();
  await page
    .getByRole('radio', { name: 'Moins de 200 €', exact: true })
    .check();
  await next.click();
  const message = page.getByText('Aucun message ne sera envoyé.', {
    exact: true,
  });
  const submit = page.getByRole('button', { name: 'Simuler ma demande' });
  expect((await message.boundingBox())!.y).toBeGreaterThan(
    (await submit.boundingBox())!.y + (await submit.boundingBox())!.height - 1,
  );
  await expectNoOverflow(page);
});

test('une recommandation sans visuel ne reçoit pas d’illustration de remplacement', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/parcours', (route) =>
    route.fulfill({
      json: {
        ...fixture,
        provenance: 'direct',
        aromes: fixture.aromes.map((arome, index) =>
          index === 0
            ? {
                ...arome,
                id: 'reglisse',
                label: 'Réglisse',
                aromes: ['réglisse'],
              }
            : arome,
        ),
      },
    }),
  );
  await preparePilot(page);
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  const card = page.locator('.composer-recommendation').filter({
    has: page.getByRole('heading', { name: 'Réglisse', exact: true }),
  });
  await expect(card.locator('[data-art=none]')).toHaveCount(1);
  await expect(card.locator('img, .ingredient-fallback')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Réglisse', exact: true }).check();
  await page
    .getByRole('button', { name: /^Demander un échantillon de/ })
    .click();
  await page.getByRole('radio', { name: 'Je teste une recette' }).check();
  await page
    .getByRole('radio', { name: 'Moins de 500 kg', exact: true })
    .check();
  await page
    .getByRole('radio', { name: 'Moins de 200 €', exact: true })
    .check();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Simuler ma demande' }).click();
  await expect(
    page.getByRole('heading', { name: 'Demande simulée' }),
  ).toBeVisible();
  await expect(page.locator('.composer-done-thumbnail')).toHaveCount(0);
});
