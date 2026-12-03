// Crée le secret partagé localement. Ne l'affiche jamais et n'écrase pas .env.
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import console from 'node:console';
import process from 'node:process';
import { URL } from 'node:url';

const file = new URL('../.env', import.meta.url);
try {
  let content;
  try {
    content = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const declarations =
    content?.match(/^\s*(?:export\s+)?DATA_API_SECRET\s*=.*$/gm) ?? [];
  if (declarations.length) {
    const value =
      declarations.length === 1 &&
      declarations[0].split('=').slice(1).join('=').trim();
    if (!value || !/^[a-f0-9]{64}$/.test(value))
      throw new Error(
        'DATA_API_SECRET déjà déclarée mais invalide ; corriger .env sans l’afficher.',
      );
    console.log('Secret Data déjà configuré ; aucune modification.');
  } else {
    const line = 'DATA_API_SECRET=' + randomBytes(32).toString('hex') + '\n';
    if (content === undefined)
      await writeFile(file, line, { mode: 0o600, flag: 'wx' });
    else await appendFile(file, '\n' + line, { mode: 0o600 });
    console.log('Secret Data généré dans .env (non affiché, ignoré par Git).');
  }
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : 'Impossible de configurer le secret.',
  );
  process.exitCode = 1;
}
