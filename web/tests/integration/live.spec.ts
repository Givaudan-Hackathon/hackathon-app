import { expect, test } from '@playwright/test';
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
  await page.getByRole('button', { name: 'Trouver mes arômes' }).click();
  await expect(
    page.getByRole('heading', {
      name: /^Découvrez 3 arômes.*mangue.*fruit de la passion/i,
    }),
  ).toBeVisible({ timeout: 40_000 });
  await completeSample(page);
  await expectNoOverflow(page);
  expect(responses).toEqual([200]);
});
