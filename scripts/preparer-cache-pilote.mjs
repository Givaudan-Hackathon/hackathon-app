// Complète un export Data sans modifier ses fichiers ni toucher à PostgreSQL.
import { Buffer } from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  parcoursDataResponseSchema,
  parcoursRequestSchema,
} from '../api/src/contracts/parcours.ts';
import { readCacheExport } from './importer-cache-parcours.mjs';
import { dataServiceAuth } from './data-service-auth.mjs';

const { values } = parseArgs({
  options: {
    source: { type: 'string' },
    output: { type: 'string' },
    'data-url': { type: 'string' },
    'recette-echantillon': { type: 'boolean' },
  },
});

async function main() {
  if (!values.output || !values['data-url'])
    throw new Error(
      'Usage : node scripts/preparer-cache-pilote.mjs --data-url http://localhost:8000 --output .scratch/cache-pilote-v1',
    );
  const source = values.source
    ? resolve(values.source)
    : fileURLToPath(
        new URL('../data-brique/data/cache_parcours/', import.meta.url),
      );
  const output = resolve(values.output);
  if (source === output)
    throw new Error('Le complément doit utiliser un nouveau dossier.');
  const headers = dataServiceAuth(values['data-url']);
  const endpoint = new URL(values['data-url']);
  if (
    !['http:', 'https:'].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw new Error('URL de la brique Data invalide.');
  endpoint.pathname = endpoint.pathname.replace(/\/$/, '') + '/parcours';
  const original = await readCacheExport(source);
  const manifest = original.manifest;
  const product = 'yaourt';
  const file = JSON.parse(await readFile(join(source, 'yaourt.json'), 'utf8'));
  const fruits = ['mangue', 'fruit-de-la-passion'];
  const sugars = [null, 'classique', 'peu', 'sans'];
  const added = [];
  const catalogueSource = new Set(
    original.rows.map(
      (row) => row.reponse.reperes_marche?.provenance.catalogue_utilise,
    ),
  );
  const cataloguePilote = new Set();

  for (const order of [fruits, [...fruits].reverse()]) {
    for (const sugar of sugars) {
      const key = [product, ...order, sugar ?? '-'].join('|');
      if (Object.hasOwn(file.reponses, key))
        throw new Error('Clé déjà présente : ' + key + '. Aucun écrasement.');
      const demande = parcoursRequestSchema.parse({
        product,
        fruits: order,
        q1: 'mure',
        q2: 'onctueux',
        sugar,
        tastes: null,
        desc: null,
      });
      const response = await globalThis.fetch(endpoint, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        redirect: 'error',
        body: JSON.stringify(demande),
        signal: globalThis.AbortSignal.timeout(35_000),
      });
      if (!response.ok)
        throw new Error('Réponse Data indisponible pour ' + key + '.');
      const reponse = parcoursDataResponseSchema.parse(await response.json());
      if (
        reponse.version_modele !== manifest.version_modele ||
        reponse.sans_resultat ||
        'provenance' in reponse ||
        'cache' in reponse ||
        reponse.compris.type_produit !== product ||
        order.some(
          (fruit, index) =>
            reponse.compris.aromes[index]
              ?.toLowerCase()
              .replaceAll(' ', '-') !== fruit,
        )
      )
        throw new Error('Réponse non compatible avec le pilote : ' + key);
      const catalogue = reponse.reperes_marche?.provenance.catalogue_utilise;
      cataloguePilote.add(catalogue);
      if (
        cataloguePilote.size !== 1 ||
        ((!catalogueSource.has(catalogue) || catalogueSource.size !== 1) &&
          !(values['recette-echantillon'] && catalogue === 'echantillon'))
      )
        throw new Error(
          'Catalogue du pilote différent de l’export. Utiliser le catalogue complet Data pour la production ; --recette-echantillon est réservé aux essais locaux.',
        );
      file.reponses[key] = { niveau: 'N0', demande, reponse };
      added.push(key);
      console.log('Calcul vérifié : ' + key);
    }
  }

  // Les fichiers non concernés sont copiés à l'identique. Aucun fichier source
  // ne peut être écrasé, même si le dossier de destination existe déjà.
  const files = new Map();
  for (const filename of manifest.fichiers) {
    files.set(
      filename,
      filename === 'yaourt.json'
        ? Buffer.from(JSON.stringify(file) + '\n')
        : await readFile(join(source, filename)),
    );
  }
  const next = {
    ...manifest,
    date: new Date().toISOString(),
    source_parcours:
      manifest.source_parcours + ' + pilote calculé via POST /parcours',
    nombre_cles: manifest.nombre_cles + added.length,
    cles_par_niveau: {
      ...manifest.cles_par_niveau,
      N0: manifest.cles_par_niveau.N0 + added.length,
    },
    cles_par_produit: {
      ...manifest.cles_par_produit,
      yaourt: manifest.cles_par_produit.yaourt + added.length,
    },
    taille_octets: [...files.values()].reduce(
      (sum, bytes) => sum + bytes.length,
      0,
    ),
    parcours_recommande: {
      cle: 'yaourt|mangue|fruit-de-la-passion|classique',
      choix: [
        'Yaourt',
        'Exotique',
        'Mangue puis fruit de la passion',
        'Mûre et juteuse',
        'Onctueux',
        'Sucré comme d’habitude (sans contrainte supplémentaire)',
      ],
    },
    ...(values['recette-echantillon'] ? { recette_uniquement: true } : {}),
    complement_pilote: {
      catalogue_utilise: [...cataloguePilote][0],
      origine: 'API Data /parcours (recette locale, à valider avec Product)',
      digest_export_source: original.digest,
      cles: added,
    },
  };
  await mkdir(output);
  for (const [filename, bytes] of files)
    await writeFile(join(output, filename), bytes, { flag: 'wx' });
  await writeFile(
    join(output, 'index.json'),
    JSON.stringify(next, null, 2) + '\n',
    {
      flag: 'wx',
    },
  );
  const checked = await readCacheExport(output);
  console.log(
    'Export complété : ' +
      checked.rows.length +
      ' réponses, SHA-256 ' +
      checked.digest,
  );
  console.log(
    values['recette-echantillon']
      ? 'Recette échantillon : import exclusivement local, jamais dans Neon.'
      : 'À faire relire par Data et Product avant import dans Neon.',
  );
}
try {
  await main();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'Génération interrompue.',
  );
  process.exitCode = 1;
}
