import assert from 'node:assert/strict';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { isDeepStrictEqual, parseArgs, TextDecoder } from 'node:util';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import pg from 'pg';
import { z } from 'zod';
import {
  parcoursCacheGuideSchema,
  parcoursDataResponseSchema,
  parcoursRequestSchema,
} from '../api/src/contracts/parcours.ts';

const sourceDefault = fileURLToPath(
  new URL('../data-brique/data/cache_parcours/', import.meta.url),
);
const versionPattern = /^[a-zA-Z0-9][-a-zA-Z0-9._]{0,119}$/;
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const level = z.enum(['N0', 'N1', 'N2']);
const uniqueList = (schema) =>
  z
    .array(schema)
    .min(1)
    .refine((items) => new Set(items).size === items.length);
const count = z.number().int().positive();
const sugar = z.enum(['classique', 'peu', 'sans']);
const manifestSchema = z
  .object({
    version_modele: z.string().min(1),
    date: z.iso.datetime({ offset: true }),
    source_parcours: z.string().min(1),
    format_cle: z.string().min(1),
    format_entree: z.string().min(1),
    niveaux_couverts: uniqueList(level),
    nombre_cles: count,
    cles_par_niveau: z.record(z.string().regex(/^N[0-2]$/), count),
    cles_par_produit: z.record(id, count),
    fichiers: uniqueList(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/)),
    taille_octets: count,
    valeurs: z.object({
      produits: uniqueList(id),
      fruits: uniqueList(id),
      sucres: uniqueList(sugar),
    }),
    regle_repli: z
      .array(
        z.object({
          etape: z.number().int().positive(),
          cle: z.string().nullable(),
          description: z.string().min(1),
        }),
      )
      .length(5),
    avertissement: z.string().min(1),
    parcours_recommande: parcoursCacheGuideSchema.optional(),
    recette_uniquement: z.literal(true).optional(),
  })
  .passthrough();
const demandeFields = new Set([
  'product',
  'fruits',
  'tastes',
  'q1',
  'q2',
  'sugar',
  'desc',
  'envie',
]);
const entrySchema = z.strictObject({
  niveau: level,
  demande: z.record(z.string(), z.unknown()),
  reponse: parcoursDataResponseSchema,
  copie_de: z.string().min(1).optional(),
});
const fileSchema = z.strictObject({
  produit: id,
  reponses: z.record(z.string(), z.unknown()),
});

class CacheImportError extends Error {}

function requireValue(condition, message) {
  if (!condition) throw new CacheImportError(message);
}

function parseSchema(schema, value, label) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const paths = result.error.issues
      .slice(0, 5)
      .map(({ path }) => path.join('.') || '(racine)')
      .join(', ');
    throw new CacheImportError(
      label + ' : structure invalide (' + paths + ').',
    );
  }
  return result.data;
}

/** JSON.parse écrase les clés dupliquées. Les refuser avant tout import. */
export function parseUniqueJson(content, label) {
  let value;
  try {
    value = JSON.parse(content);
  } catch {
    throw new CacheImportError(label + ' : JSON invalide.');
  }
  // La syntaxe est déjà validée. Parcourir les chaînes et délimiteurs
  // hors chaînes suffit pour retrouver la portée de chaque propriété.
  const stack = [];
  for (const match of content.matchAll(
    /("(?:\\.|[^"\\])*")(\s*:)?|([{}[\]])/g,
  )) {
    if (match[2]) {
      const keys = stack.at(-1);
      const key = JSON.parse(match[1]);
      requireValue(!keys.has(key), label + ' : propriété JSON dupliquée.');
      keys.add(key);
    } else if (match[3] === '{') stack.push(new Set());
    else if (match[3] === '[') stack.push(null);
    else if (match[3] === '}' || match[3] === ']') stack.pop();
  }
  return value;
}

function sameKeys(a, b) {
  return isDeepStrictEqual([...a].sort(), [...b].sort());
}

function validateEntry(raw, key, product, manifest) {
  const label = 'Entrée ' + key;
  const entry = parseSchema(entrySchema, raw, label);
  const demande = parseSchema(
    parcoursRequestSchema,
    entry.demande,
    label + '/demande',
  );
  requireValue(
    Object.keys(entry.demande).every((field) => demandeFields.has(field)),
    label + ' : champ de demande hors contrat.',
  );
  if ('envie' in entry.demande)
    parseSchema(id, entry.demande.envie, label + '/envie');
  const fruits = demande.fruits;
  requireValue(
    demande.product === product &&
      fruits.length >= 1 &&
      fruits.length <= 2 &&
      new Set(fruits).size === fruits.length &&
      fruits.every((fruit) => manifest.valeurs.fruits.includes(fruit)) &&
      (demande.sugar == null ||
        manifest.valeurs.sucres.includes(demande.sugar)),
    label + ' : demande incompatible avec le manifeste.',
  );
  requireValue(
    key ===
      [product, fruits[0], fruits[1] ?? '-', demande.sugar ?? '-'].join('|'),
    label + ' : clé incompatible avec la demande.',
  );
  requireValue(
    entry.reponse.version_modele === manifest.version_modele &&
      !('provenance' in entry.reponse) &&
      !('cache' in entry.reponse),
    label + ' : version de modèle ou métadonnées de réponse incompatibles.',
  );
  if (entry.niveau !== 'N0') {
    requireValue(
      fruits.length === 1 &&
        Object.keys(entry.demande).every((field) =>
          ['product', 'fruits', 'sugar'].includes(field),
        ) &&
        (entry.niveau === 'N1'
          ? !('sugar' in entry.demande)
          : demande.sugar != null),
      label + ' : demande incompatible avec le niveau.',
    );
  }
  const copied = entry.niveau === 'N2' && demande.sugar === 'classique';
  requireValue(
    copied
      ? entry.copie_de === [product, fruits[0], '-', '-'].join('|')
      : entry.copie_de === undefined,
    label + ' : référence de copie invalide.',
  );
  return {
    cache_key: key,
    niveau: entry.niveau,
    demande: entry.demande,
    reponse: entry.reponse,
    copie_de: entry.copie_de ?? null,
  };
}

async function readNormalizedFile(path) {
  const raw = await readFile(path);
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
      .decode(raw)
      .replace(/\r\n/g, '\n');
    return {
      text,
      bytes: Buffer.from(text, 'utf8'),
      windowsBytes: Buffer.byteLength(text.replace(/\n/g, '\r\n'), 'utf8'),
    };
  } catch {
    throw new CacheImportError('Fichier non encodé en UTF-8.');
  }
}

/** Vérification complète avant de commencer une transaction PostgreSQL. */
export async function readCacheExport(directory = sourceDefault) {
  const manifestFile = await readNormalizedFile(join(directory, 'index.json'));
  const manifest = parseSchema(
    manifestSchema,
    parseUniqueJson(manifestFile.text, 'index.json'),
    'index.json',
  );
  requireValue(
    sameKeys(
      manifest.fichiers,
      manifest.valeurs.produits.map((product) => product + '.json'),
    ) &&
      sameKeys(
        manifest.fichiers,
        (await readdir(directory)).filter(
          (file) => file.endsWith('.json') && file !== 'index.json',
        ),
      ),
    'index.json : liste des fichiers incohérente.',
  );
  requireValue(
    sameKeys(manifest.niveaux_couverts, ['N0', 'N1', 'N2']) &&
      sameKeys(
        Object.keys(manifest.cles_par_niveau),
        manifest.niveaux_couverts,
      ),
    'index.json : niveaux couverts incohérents pour cet export N0/N1/N2.',
  );
  requireValue(
    manifest.format_cle.startsWith('produit|fruit1|fruit2|sucre') &&
      isDeepStrictEqual(
        manifest.regle_repli.map(({ etape, cle }) => [etape, cle]),
        [
          [1, 'produit|fruit1|fruit2|sucre'],
          [2, 'produit|fruit1|fruit2|-'],
          [3, 'produit|fruit1|-|sucre'],
          [4, 'produit|fruit1|-|-'],
          [5, null],
        ],
      ),
    'index.json : format de clé ou règle de repli incompatible.',
  );
  // Empreinte déterministe des fichiers originaux (y compris le manifeste).
  // Seules les fins de ligne CRLF sont normalisées pour les checkouts Windows/WSL.
  // Noms, longueurs et contenus empêchent toute concaténation ambiguë.
  const hash = createHash('sha256');
  const addFile = (name, bytes) => {
    hash.update(name + '\0' + bytes.length + '\0');
    hash.update(bytes);
  };
  addFile('index.json', manifestFile.bytes);

  let size = 0;
  let windowsSize = 0;
  const rows = new Map();
  const byLevel = new Map();
  const byProduct = new Map();
  for (const filename of [...manifest.fichiers].sort()) {
    const { text, bytes, windowsBytes } = await readNormalizedFile(
      join(directory, filename),
    );
    size += bytes.length;
    windowsSize += windowsBytes;
    addFile(filename, bytes);
    const file = parseSchema(
      fileSchema,
      parseUniqueJson(text, filename),
      filename,
    );
    requireValue(
      filename === file.produit + '.json',
      filename + ' : produit incompatible avec le fichier.',
    );
    for (const [key, raw] of Object.entries(file.reponses)) {
      requireValue(!rows.has(key), filename + ' : clé en double.');
      const row = validateEntry(raw, key, file.produit, manifest);
      rows.set(key, row);
      byProduct.set(file.produit, (byProduct.get(file.produit) ?? 0) + 1);
      byLevel.set(row.niveau, (byLevel.get(row.niveau) ?? 0) + 1);
    }
  }
  requireValue(
    // Le manifeste de PR #43 a été généré sur Windows (CRLF), tandis
    // que Git normalise les fichiers JSON en LF.
    [size, windowsSize].includes(manifest.taille_octets) &&
      rows.size === manifest.nombre_cles &&
      isDeepStrictEqual(
        Object.fromEntries(byProduct),
        manifest.cles_par_produit,
      ) &&
      isDeepStrictEqual(Object.fromEntries(byLevel), manifest.cles_par_niveau),
    'index.json : tailles ou comptages incohérents.',
  );
  // Un export prétendant couvrir N1 et N2 doit effectivement contenir
  // toutes les combinaisons annoncées. N0 reste la liste d'exemples livrée.
  for (const product of manifest.valeurs.produits) {
    for (const fruit of manifest.valeurs.fruits) {
      requireValue(
        rows.get([product, fruit, '-', '-'].join('|'))?.niveau === 'N1',
        'Couverture N1 incomplète.',
      );
      for (const sucre of manifest.valeurs.sucres)
        requireValue(
          rows.get([product, fruit, '-', sucre].join('|'))?.niveau === 'N2',
          'Couverture N2 incomplète.',
        );
    }
  }
  for (const row of rows.values()) {
    if (!row.copie_de) continue;
    const original = rows.get(row.copie_de);
    requireValue(
      original?.niveau === 'N1' &&
        isDeepStrictEqual(original.reponse, row.reponse),
      'Entrée ' + row.cache_key + ' : copie différente de la réponse N1.',
    );
  }
  if (manifest.parcours_recommande) {
    const recommended = rows.get(manifest.parcours_recommande.cle);
    requireValue(
      recommended?.niveau === 'N0' && !recommended.reponse.sans_resultat,
      'Le parcours recommandé doit désigner une réponse N0 utilisable.',
    );
  }
  return { manifest, rows: [...rows.values()], digest: hash.digest('hex') };
}

export function migrationConnectionString(raw, local) {
  const url = raw && URL.parse(raw);
  requireValue(
    url &&
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      url.hostname &&
      url.username &&
      url.pathname.length > 1 &&
      !url.searchParams.has('host'),
    'DATABASE_MIGRATION_URL doit désigner le rôle et la base de migration PostgreSQL.',
  );
  // Le mode sans TLS est exclusivement destiné au PostgreSQL Docker local.
  if (local)
    requireValue(
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname),
      '--local est réservé au PostgreSQL sur loopback.',
    );
  else
    requireValue(
      process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0',
      'La vérification des certificats TLS doit rester activée.',
    );
  url.searchParams.set('sslmode', local ? 'disable' : 'verify-full');
  return url.href;
}

/** Atomicité et idempotence par version, y compris deux imports concurrents. */
export async function importCache(
  client,
  version,
  cache,
  { local = false } = {},
) {
  assert.match(version, versionPattern);
  const { manifest, rows, digest } = cache;
  requireValue(
    !manifest.recette_uniquement || local,
    'Cet export de recette échantillon ne peut pas être importé en production.',
  );
  await client.query('BEGIN');
  try {
    const inserted = await client.query(
      'INSERT INTO public.parcours_cache_versions (version, digest, generated_at, manifest) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (version) DO NOTHING RETURNING version',
      [version, digest, manifest.date, JSON.stringify(manifest)],
    );
    if (!inserted.rowCount) {
      const existing = await client.query(
        'SELECT digest, manifest FROM public.parcours_cache_versions WHERE version = $1',
        [version],
      );
      requireValue(
        existing.rows[0]?.digest === digest &&
          isDeepStrictEqual(existing.rows[0]?.manifest, manifest),
        'Cette version existe déjà avec un contenu différent. Utiliser une nouvelle version.',
      );
      // Ne pas considérer l'opération comme réussie si le cache importé
      // a entre-temps été modifié ou supprimé par un opérateur.
      const stored = await client.query(
        'SELECT cache_key, niveau, demande, reponse, copie_de FROM public.parcours_cache_entries WHERE version = $1',
        [version],
      );
      const expected = new Map(rows.map((row) => [row.cache_key, row]));
      requireValue(
        stored.rows.length === rows.length &&
          stored.rows.every((row) =>
            isDeepStrictEqual(row, expected.get(row.cache_key)),
          ),
        'Cette version existe mais les réponses stockées diffèrent. Corriger via une opération de livraison distincte.',
      );
      await client.query('COMMIT');
      return 'déjà importé';
    }
    const result = await client.query(
      `INSERT INTO public.parcours_cache_entries
        (version, cache_key, niveau, demande, reponse, copie_de)
      SELECT $1, cache_key, niveau, demande, reponse, copie_de
      FROM jsonb_to_recordset($2::jsonb)
        AS entree(cache_key text, niveau text, demande jsonb, reponse jsonb, copie_de text)`,
      [version, JSON.stringify(rows)],
    );
    requireValue(
      result.rowCount === rows.length,
      'Nombre de lignes importées inattendu.',
    );
    await client.query('COMMIT');
    return 'importé';
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      version: { type: 'string' },
      source: { type: 'string' },
      check: { type: 'boolean' },
      local: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(
      'npm run cache:import -- --version <version> [--source <dossier>] [--check] [--local]',
    );
    return;
  }
  requireValue(
    typeof values.version === 'string' && versionPattern.test(values.version),
    'Indiquer une version explicite avec --version <identifiant>.',
  );
  const cache = await readCacheExport(
    values.source ? resolve(values.source) : sourceDefault,
  );
  console.log(
    'Export validé : ' +
      cache.rows.length +
      ' réponses, modèle ' +
      cache.manifest.version_modele +
      ', SHA-256 ' +
      cache.digest,
  );
  if (values.check) return;
  requireValue(
    !cache.manifest.recette_uniquement || values.local,
    'Cet export de recette échantillon ne peut pas être importé en production.',
  );
  const connectionString = migrationConnectionString(
    process.env.DATABASE_MIGRATION_URL,
    values.local,
  );
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 120_000,
    lock_timeout: 15_000,
  });
  try {
    await client.connect();
    const result = await importCache(client, values.version, cache, {
      local: values.local,
    });
    console.log(
      'Cache ' +
        values.version +
        ' : ' +
        result +
        ' (' +
        cache.rows.length +
        ' réponses).',
    );
  } finally {
    await client.end();
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    await main();
  } catch (error) {
    // Aucun objet d'erreur PG ni chaîne de connexion dans les journaux.
    const message =
      error instanceof CacheImportError
        ? error.message
        : error instanceof Error && 'code' in error
          ? 'Opération interrompue (' +
            error.code +
            '). Vérifier le fichier, la connexion, les permissions et la migration SQL.'
          : 'Import interrompu. Vérifier les paramètres avec --help.';
    console.error(message);
    process.exitCode = 1;
  }
}
