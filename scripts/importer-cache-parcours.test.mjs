import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { URL } from 'node:url';
import {
  importCache,
  migrationConnectionString,
  parseUniqueJson,
  readCacheExport,
} from './importer-cache-parcours.mjs';

const originalDir = new URL(
  '../data-brique/data/cache_parcours/',
  import.meta.url,
);
const version = 'parcours-2026-12-01-v2.3.0';
const dataFile = JSON.parse(
  await readFile(new URL('yaourt.json', originalDir), 'utf8'),
);
const index = JSON.parse(
  await readFile(new URL('index.json', originalDir), 'utf8'),
);

async function fixture(t, edit = () => {}, crlf = false) {
  const directory = await mkdtemp(join(tmpdir(), 'givaudan-cache-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const manifest = globalThis.structuredClone(index);
  const file = {
    produit: 'yaourt',
    reponses: globalThis.structuredClone(
      Object.fromEntries(
        Object.entries(dataFile.reponses).filter(
          ([key]) =>
            key.startsWith('yaourt|mangue|') || key.startsWith('yaourt|coco|'),
        ),
      ),
    ),
  };
  const size = Object.keys(file.reponses).length;
  Object.assign(manifest, {
    valeurs: {
      produits: ['yaourt'],
      fruits: ['mangue', 'coco'],
      sucres: ['classique', 'peu', 'sans'],
    },
    fichiers: ['yaourt.json'],
    nombre_cles: size,
    cles_par_niveau: { N0: 1, N1: 2, N2: 6 },
    cles_par_produit: { yaourt: size },
  });
  edit(file, manifest);
  const content = JSON.stringify(file) + '\n';
  // Comme l'export d'origine : comptage Windows, checkout éventuellement LF.
  if (manifest.taille_octets === index.taille_octets)
    manifest.taille_octets = Buffer.byteLength(
      content.replaceAll('\n', '\r\n'),
    );
  await writeFile(
    join(directory, 'index.json'),
    JSON.stringify(manifest, null, 2).replaceAll('\n', crlf ? '\r\n' : '\n') +
      (crlf ? '\r\n' : '\n'),
  );
  await writeFile(
    join(directory, 'yaourt.json'),
    crlf ? content.replaceAll('\n', '\r\n') : content,
  );
  return directory;
}

describe('export Data du cache du parcours', () => {
  it('valide les 1 946 réponses réellement livrées dans PR #45', async () => {
    const data = await readCacheExport();
    assert.equal(data.rows.length, 1946);
    assert.equal(data.manifest.version_modele, 'v2.4.0-parcours');
    assert.equal(data.rows.filter((row) => row.copie_de).length, 486);
    assert.match(data.digest, /^[a-f0-9]{64}$/);
  });
  it('valide le guide seulement s’il cible une réponse N0 utilisable', async (t) => {
    const key = Object.keys(dataFile.reponses).find(
      (key) => dataFile.reponses[key].niveau === 'N0',
    );
    const guide = { cle: key, choix: ['Yaourt', 'Mangue et coco'] };
    const valid = await fixture(t, (file, manifest) => {
      manifest.parcours_recommande = guide;
      file.reponses[key].reponse.sans_resultat = false;
    });
    assert.deepEqual(
      (await readCacheExport(valid)).manifest.parcours_recommande,
      guide,
    );
    const invalid = await fixture(t, (_, manifest) => {
      manifest.parcours_recommande = { ...guide, cle: 'yaourt|mangue|-|-' };
    });
    await assert.rejects(readCacheExport(invalid), /réponse N0 utilisable/);
  });
  it('produit la même empreinte en CRLF et LF', async (t) => {
    const a = await readCacheExport(await fixture(t));
    const b = await readCacheExport(await fixture(t, undefined, true));
    assert.equal(a.digest, b.digest);
    assert.deepEqual(a.rows, b.rows);
  });
  it('détecte les clés JSON dupliquées, même sous des écritures échappées', () => {
    assert.throws(
      () => parseUniqueJson('{"a": 1, "\\u0061": 2}', 'dupliqué'),
      /dupliquée/,
    );
    assert.deepEqual(
      parseUniqueJson('{"a": [{"x": "}"}, {"x": "["}]}', 'correct'),
      { a: [{ x: '}' }, { x: '[' }] },
    );
  });
  it('refuse une entrée dont la clé ne correspond pas à la demande', async (t) => {
    const dir = await fixture(t, (file) => {
      file.reponses['yaourt|mangue|-|-'].demande.fruits = ['coco'];
    });
    await assert.rejects(readCacheExport(dir), /clé incompatible/);
  });
  it('refuse une réponse incomplète, avant toute écriture', async (t) => {
    const dir = await fixture(t, (file) => {
      file.reponses['yaourt|mangue|-|-'].reponse.aromes.pop();
    });
    await assert.rejects(readCacheExport(dir), /structure invalide/);
  });
  it('refuse une réponse N2 déclarée identique à N1 mais différente', async (t) => {
    const dir = await fixture(t, (file) => {
      file.reponses['yaourt|mangue|-|classique'].reponse.aromes[0].description =
        'Différente de la source déclarée.';
    });
    await assert.rejects(readCacheExport(dir), /copie différente/);
  });
  it('refuse les divergences entre manifeste et nombre de réponses', async (t) => {
    const dir = await fixture(t, (_file, manifest) => {
      manifest.nombre_cles += 1;
    });
    await assert.rejects(readCacheExport(dir), /comptages incohérents/);
  });
  it('refuse un niveau déclaré complet avec une combinaison manquante', async (t) => {
    const dir = await fixture(t, (file, manifest) => {
      delete file.reponses['yaourt|mangue|-|sans'];
      manifest.nombre_cles -= 1;
      manifest.cles_par_produit.yaourt -= 1;
      manifest.cles_par_niveau.N2 -= 1;
    });
    await assert.rejects(readCacheExport(dir), /Couverture N2 incomplète/);
  });
});

describe('connexion de migration', () => {
  it('impose TLS avec vérification du certificat pour la base distante', () => {
    const url = migrationConnectionString(
      'postgres://user:pass@example.test/app?sslmode=no-verify',
    );
    assert.equal(new URL(url).searchParams.get('sslmode'), 'verify-full');
  });
  it('interdit le mode local pour une adresse distante même via host=…', () => {
    assert.throws(
      () =>
        migrationConnectionString(
          'postgres://user:pass@example.test/app',
          true,
        ),
      /loopback/,
    );
    assert.throws(
      () =>
        migrationConnectionString(
          'postgres://user:pass@localhost/app?host=outside.test',
          true,
        ),
      /DATABASE_MIGRATION_URL/,
    );
  });
});

describe('import transactionnel', () => {
  function fakeClient(steps) {
    const calls = [];
    return {
      calls,
      async query(sql, params) {
        calls.push({ sql, params });
        const step = steps.shift();
        assert.ok(step, 'Requête SQL inattendue');
        assert.match(sql, step.sql);
        if (step.error) throw step.error;
        return step.result ?? {};
      },
    };
  }

  it('refuse d’importer une recette échantillon vers une base distante', async (t) => {
    const cache = await readCacheExport(await fixture(t));
    cache.manifest.recette_uniquement = true;
    const client = fakeClient([]);
    await assert.rejects(
      importCache(client, version, cache),
      /ne peut pas être importé en production/,
    );
    assert.equal(client.calls.length, 0);
  });

  it('insère une version complète en une transaction paramétrée', async (t) => {
    const cache = await readCacheExport(await fixture(t));
    const client = fakeClient([
      { sql: /^BEGIN$/ },
      {
        sql: /^INSERT INTO public\.parcours_cache_versions/,
        result: { rowCount: 1 },
      },
      {
        sql: /^INSERT INTO public\.parcours_cache_entries/,
        result: { rowCount: cache.rows.length },
      },
      { sql: /^COMMIT$/ },
    ]);
    assert.equal(await importCache(client, version, cache), 'importé');
    assert.equal(client.calls[1].params[0], version);
    assert.equal(client.calls[1].params[1], cache.digest);
    assert.equal(client.calls[2].params[0], version);
    assert.deepEqual(JSON.parse(client.calls[2].params[1]), cache.rows);
  });
  it('réimporter le contenu identique vérifie les réponses sans INSERT des entrées', async (t) => {
    const cache = await readCacheExport(await fixture(t));
    const client = fakeClient([
      { sql: /^BEGIN$/ },
      {
        sql: /^INSERT INTO public\.parcours_cache_versions/,
        result: { rowCount: 0 },
      },
      {
        sql: /^SELECT digest, manifest/,
        result: { rows: [{ digest: cache.digest, manifest: cache.manifest }] },
      },
      { sql: /^SELECT cache_key/, result: { rows: cache.rows } },
      { sql: /^COMMIT$/ },
    ]);
    assert.equal(await importCache(client, version, cache), 'déjà importé');
  });
  it('refuse la réutilisation d’une version existante avec un contenu différent', async (t) => {
    const cache = await readCacheExport(await fixture(t));
    const client = fakeClient([
      { sql: /^BEGIN$/ },
      {
        sql: /^INSERT INTO public\.parcours_cache_versions/,
        result: { rowCount: 0 },
      },
      {
        sql: /^SELECT digest, manifest/,
        result: { rows: [{ digest: 'different', manifest: cache.manifest }] },
      },
      { sql: /^ROLLBACK$/ },
    ]);
    await assert.rejects(
      importCache(client, version, cache),
      /contenu différent/,
    );
  });
  it('effectue un rollback si une insertion échoue', async (t) => {
    const cache = await readCacheExport(await fixture(t));
    const client = fakeClient([
      { sql: /^BEGIN$/ },
      {
        sql: /^INSERT INTO public\.parcours_cache_versions/,
        result: { rowCount: 1 },
      },
      {
        sql: /^INSERT INTO public\.parcours_cache_entries/,
        error: new Error('SQL test'),
      },
      { sql: /^ROLLBACK$/ },
    ]);
    await assert.rejects(importCache(client, version, cache), /SQL test/);
  });
});
