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

test('une réponse partielle identifie ses limites avant les recommandations', async ({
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
  await expect(notice).toBeInViewport();
  await expect(notice).toContainText('Correspondance partielle');
  await expect(notice).toContainText('Goûts pris en compte : Mangue.');
  await expect(notice).toContainText('certains goûts sélectionnés');
  await expect(notice).toContainText('la nuance gustative');
  await expect(notice).toContainText('la texture');
  await expect(notice.locator('ol > li')).toHaveText(choix_recommandes);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText(/^Voici 3 arômes.*mangue$/i);
  await expect(title).not.toContainText(/passion/i);
  const cranberry = page.locator('.composer-recommendation').filter({
    has: page.getByRole('heading', { name: 'Mangue + cranberry', exact: true }),
  });
  await expect(
    cranberry.locator('.composer-recommendation-secondary-image'),
  ).toHaveAttribute('src', /canneberge/);
  const cards = page.locator('.composer-recommendation-grid');
  expect((await notice.boundingBox())!.y).toBeLessThan(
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
  await expect(notice).toBeVisible();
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
    await expect(page.getByText(/Correspondance partielle/)).toHaveCount(0);
    await expect(page.locator('.composer-cache-guide')).toHaveCount(0);
    await expectNoOverflow(page);
  });
}
