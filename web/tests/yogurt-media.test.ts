import assert from 'node:assert/strict';
import test from 'node:test';
import {
  yogurtVisualFor as visual,
  yogurtMarks as m,
} from '../src/features/composer/composer-yogurt-media.ts';

const pair = ['mangue', 'fruit-de-la-passion'];
test('les étapes de la composition suivent les nouveaux repères sans ajouter de coco', () => {
  assert.equal(
    visual('produit', pair, 'mure', 'onctueux', 'classique').target,
    m.yogurt,
  );
  assert.equal(
    visual('envie', pair, 'mure', 'onctueux', 'classique').target,
    m.yogurt,
  );
  assert.equal(visual('gout', ['mangue'], null, null, null).target, m.mango);
  assert.equal(visual('gout', pair, null, null, null).target, m.passion);
  assert.equal(visual('nuance', pair, 'mure', null, null).target, m.coulis);
});
test('la passion seule et les goûts supplémentaires ne produisent pas de faux ingrédient', () => {
  assert.equal(
    visual('recap', ['fruit-de-la-passion'], 'mure', 'ferme', 'classique', true)
      .target,
    m.yogurt,
  );
  assert.equal(
    visual('recap', ['mangue', 'ananas'], 'mure', 'ferme', 'classique', true)
      .target,
    m.mango,
  );
  assert.equal(
    visual('gout', [...pair, 'banane'], null, null, null).target,
    m.passion,
  );
});
test('la nuance modifie seulement le coulis et la texture ne change pas le repère', () => {
  assert.equal(visual('nuance', pair, 'mure', null, null).tint, null);
  assert.match(
    visual('nuance', pair, 'acidulee', null, null).tint ?? '',
    /hue-rotate\(34deg\)/,
  );
  assert.equal(visual('nuance', pair, 'nsp', null, null).target, m.passion);
  const firm = visual('precisions', pair, 'mure', 'ferme', null);
  assert.equal(firm.firm, true);
  assert.equal(firm.target, m.coulis);
});
test('les cristaux et la goutte n’apparaissent que si la prise respecte le sucre choisi', () => {
  assert.equal(
    visual('recap', pair, 'mure', 'onctueux', 'sans', true).target,
    m.coulis,
  );
  assert.equal(
    visual('recap', pair, 'mure', 'onctueux', null, true).target,
    m.coulis,
  );
  assert.equal(
    visual('recap', pair, 'mure', 'onctueux', 'peu', true).target,
    m.sugar,
  );
  assert.equal(
    visual('recap', pair, 'mure', 'onctueux', 'peu').sugarBlend,
    0.45,
  );
  assert.equal(
    visual('recap', pair, 'mure', 'onctueux', 'classique').target,
    m.sugar,
  );
  assert.equal(
    visual('chargement', pair, 'mure', 'onctueux', 'classique', true).target,
    m.aroma,
  );
});
