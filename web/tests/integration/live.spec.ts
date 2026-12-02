import { expect, test } from '@playwright/test';
import { parcoursResponseSchema } from '../../../api/src/contracts/parcours.ts';
import {
  completeSample,
  expectNoOverflow,
  preparePilot,
} from '../composer-pilot.ts';

test('parcours réel React, Nest et Python jusqu’à la demande simulée', async ({
  page,
}) => {
  const responses: number[] = [];
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === '/api/parcours') {
      responses.push(response.status());
    }
  });

  await preparePilot(page);
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/parcours' &&
        response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Trouver mes arômes' }).click(),
  ]);
  const result = parcoursResponseSchema.parse(await response.json());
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
});
