import { expect, test } from '@playwright/test';
import { parcoursResponseSchema } from '../../../api/src/contracts/parcours.ts';
import {
  completeSample,
  expectNoOverflow,
  preparePilot,
} from '../composer-pilot.ts';

test('parcours réel React et Nest, avec Data directe ou cache', async ({
  page,
}) => {
  const responses: number[] = [];
  let secretInBrowser = false;
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.startsWith('/api/') &&
      request.headers().authorization
    )
      secretInBrowser = true;
  });
  await page.addInitScript(() => {
    const securityWindow = window as unknown as Window & {
      cspViolations: string[];
    };
    securityWindow.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      securityWindow.cspViolations.push(event.violatedDirective),
    );
  });
  const config = await page.request.get('/api/parcours/config');
  expect(config.ok()).toBe(true);
  const { mode } = await config.json();
  expect(['cache', 'direct']).toContain(mode);

  page.on('response', (response) => {
    if (new URL(response.url()).pathname === '/api/parcours') {
      responses.push(response.status());
    }
  });

  await preparePilot(page, mode === 'cache');
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/parcours' &&
        response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Trouver mes arômes' }).click(),
  ]);
  const result = parcoursResponseSchema.parse(await response.json());
  expect(result.provenance).toBe(mode);
  if (mode === 'cache') expect(result.cache?.statut).toBe('exact');
  expect(result.aromes).toHaveLength(3);
  const selected = result.aromes[0];
  expect(selected.aromes).toEqual(
    expect.arrayContaining(['mangue', 'fruit de la passion']),
  );
  await expect(
    page.getByRole('heading', {
      name: /^Découvrez 3 arômes.*mangue.*fruit de la passion/i,
    }),
  ).toBeVisible({ timeout: 40_000 });
  await completeSample(page, selected.nom_arome ?? selected.label);
  await expectNoOverflow(page);
  expect(responses).toEqual([200]);
  expect(secretInBrowser).toBe(false);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as Window & { cspViolations: string[] })
          .cspViolations,
    ),
  ).toEqual([]);
});
