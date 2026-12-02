import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adjustPrompt,
  displayPrompt,
  editPrompt,
  recapPrompt,
} from '../src/features/composer/composer-prompt.ts';
import type { ComposerDraft } from '../src/features/composer/composer-types.ts';
import { cacheRequestFruits } from '../src/features/composer/composer-demo-order.ts';

const draft: ComposerDraft = {
  product: 'glace',
  envie: 'exotique',
  fruits: ['mangue', 'ananas', 'banane'],
  tastes: '',
  q1: 'mure',
  q2: null,
  sugar: 'classique',
  desc: '',
};

test('un complément reste distinct des choix générés', () => {
  const base = recapPrompt(draft);
  const appended = {
    ...draft,
    ...editPrompt(draft, base + '\n\nSans colorant'),
  };
  assert.equal(appended.desc, 'Sans colorant');
  assert.equal(displayPrompt(appended), base + '\n\nSans colorant');
  const changed: ComposerDraft = { ...appended, sugar: 'peu' };
  assert.equal(
    displayPrompt(changed),
    recapPrompt(changed) + '\n\nSans colorant',
  );
});

test('une reformulation complète ne reçoit jamais le texte initial en double', () => {
  const rewritten = recapPrompt(draft).replace(
    'Je souhaite une mangue',
    'Je veux absolument de la banane et une mangue',
  );
  const edited = { ...draft, ...editPrompt(draft, rewritten) };
  assert.equal(edited.desc, rewritten);
  assert.equal(displayPrompt(edited), rewritten);
  const changed: ComposerDraft = { ...edited, sugar: 'peu' };
  assert.equal(displayPrompt(changed), rewritten);
  assert.equal(
    displayPrompt(adjustPrompt(changed, 'Sans colorant')),
    rewritten + ' Sans colorant',
  );
  assert.equal(displayPrompt(adjustPrompt(draft, rewritten)), rewritten);
  const pasted = {
    ...draft,
    ...editPrompt(draft, recapPrompt(draft) + '\n\n' + rewritten),
  };
  assert.equal(displayPrompt(pasted), rewritten);
  assert.equal(pasted.desc, rewritten);
});

test('un texte volontairement effacé reste vide', () => {
  const erased = { ...draft, ...editPrompt(draft, '') };
  assert.equal(displayPrompt(erased), '');
});

test('le cache retrouve son couple ordonné même après une sélection dans l’ordre inverse', () => {
  const manifest = ['mangue', 'fruit-de-la-passion'];
  const selected = ['fruit-de-la-passion', 'mangue'];
  assert.deepEqual(cacheRequestFruits(manifest, manifest), manifest);
  assert.deepEqual(cacheRequestFruits(selected, manifest), manifest);
  assert.deepEqual(cacheRequestFruits(selected), selected);
  assert.deepEqual(cacheRequestFruits(['fruit-de-la-passion'], manifest), [
    'fruit-de-la-passion',
  ]);
});
