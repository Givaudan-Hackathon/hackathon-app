import {
  BadGatewayException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { z } from 'zod';
import {
  parcoursCacheGuideSchema,
  parcoursDataResponseSchema,
  parcoursRequestSchema,
  type ParcoursIgnoredField,
  type ParcoursResponse,
} from '../contracts/parcours.js';
import { PG_POOL } from '../database/database.module.js';

type Request = z.output<typeof parcoursRequestSchema>;
type CacheRow = {
  manifest: unknown;
  cache_key: string | null;
  demande: unknown;
  reponse: unknown;
};

const manifestSchema = z.object({
  version_modele: z.string().min(1),
  parcours_recommande: parcoursCacheGuideSchema.optional(),
});

function cacheUnavailable() {
  return new ServiceUnavailableException(
    'Les recommandations précalculées sont momentanément indisponibles.',
  );
}

function cacheInvalid() {
  return new BadGatewayException(
    'Une réponse précalculée ne respecte pas le contrat du parcours.',
  );
}

function normalizeRequest(request: Request) {
  return {
    product: request.product.trim(),
    fruits: request.fruits.map((fruit) => fruit.trim()).filter(Boolean),
    tastes: request.tastes?.trim() || null,
    desc: request.desc?.trim() || null,
    q1: request.q1 ?? null,
    q2: request.q2 ?? null,
    sugar: request.sugar ?? null,
  };
}

type Normalized = ReturnType<typeof normalizeRequest>;

function isId(input: string): boolean {
  return input.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input);
}

function key(
  product: string,
  first: string,
  second: string | null,
  sugar: Normalized['sugar'],
): string {
  return [product, first, second ?? '-', sugar ?? '-'].join('|');
}

function keyFor(request: Normalized) {
  return request.fruits[0]
    ? key(
        request.product,
        request.fruits[0],
        request.fruits[1] ?? null,
        request.sugar,
      )
    : null;
}

// Le manifeste Data ordonne les replis par nombre de fruits puis par sucre.
// « classique » est équivalent à l'absence de contrainte (copie de N1).
// En revanche, retirer « peu » ou « sans » serait une autre demande.
function candidateKeys(request: Normalized): string[] {
  const [first, second] = request.fruits;
  if (!isId(request.product) || !first || !isId(first)) return [];
  const sugars: Normalized['sugar'][] = [request.sugar];
  if (request.sugar === 'classique') sugars.push(null);
  if (request.sugar === null) sugars.push('classique');
  const fruitPairs = second && isId(second) ? [second, null] : [null];
  return fruitPairs.flatMap((fruit) =>
    sugars.map((sugar) => key(request.product, first, fruit, sugar)),
  );
}

function compatible(
  request: Normalized,
  stored: Normalized,
): ParcoursIgnoredField[] | null {
  // On ne remplace jamais le produit, le texte libre ni une contrainte de sucre.
  if (
    request.product !== stored.product ||
    request.tastes !== stored.tastes ||
    request.desc !== stored.desc
  )
    return null;

  const ignored: ParcoursIgnoredField[] = [];
  if (
    request.fruits.length !== stored.fruits.length ||
    request.fruits.some((fruit, index) => fruit !== stored.fruits[index])
  ) {
    // Le seul repli autorisé sur les goûts est la réponse du premier fruit.
    if (stored.fruits.length !== 1 || stored.fruits[0] !== request.fruits[0])
      return null;
    ignored.push('fruits');
  }

  for (const field of ['q1', 'q2'] as const) {
    if (request[field] !== stored[field]) {
      // Une précision omise doit être signalée; une précision contradictoire
      // ou présente uniquement dans l'ancienne réponse rend la réponse impropre.
      if (stored[field] !== null) return null;
      ignored.push(field);
    }
  }

  if (request.sugar !== stored.sugar) {
    if (
      (request.sugar !== null && request.sugar !== 'classique') ||
      (stored.sugar !== null && stored.sugar !== 'classique')
    )
      return null;
    ignored.push('sugar');
  }

  return ignored;
}

@Injectable()
export class ParcoursCacheService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async guide(): Promise<{
    choix_recommandes?: string[];
    fruits_recommandes?: string[];
  }> {
    const version = process.env.PARCOURS_CACHE_VERSION?.trim();
    if (!version) throw cacheUnavailable();
    let rows: { manifest: unknown; demande: unknown }[];
    try {
      ({ rows } = await this.pool.query<{
        manifest: unknown;
        demande: unknown;
      }>(
        `SELECT v.manifest, e.demande
          FROM public.parcours_cache_versions AS v
          LEFT JOIN public.parcours_cache_entries AS e
            ON e.version = v.version
            AND e.cache_key = v.manifest->'parcours_recommande'->>'cle'
          WHERE v.version = $1`,
        [version],
      ));
    } catch {
      throw cacheUnavailable();
    }
    if (!rows.length) throw cacheUnavailable();
    const manifest = manifestSchema.safeParse(rows[0].manifest);
    if (!manifest.success) throw cacheInvalid();
    const guide = manifest.data.parcours_recommande;
    if (!guide) return {};
    const input = parcoursRequestSchema.safeParse(rows[0].demande);
    if (!input.success || !input.data.fruits.length) throw cacheInvalid();
    return {
      choix_recommandes: guide.choix,
      fruits_recommandes: input.data.fruits,
    };
  }

  async recommend(input: Request): Promise<ParcoursResponse> {
    const version = process.env.PARCOURS_CACHE_VERSION?.trim();
    if (!version) throw cacheUnavailable();

    const request = normalizeRequest(input);
    const keys = candidateKeys(request);
    let rows: CacheRow[];
    try {
      ({ rows } = await this.pool.query<CacheRow>(
        `SELECT v.manifest, e.cache_key, e.demande, e.reponse
          FROM public.parcours_cache_versions AS v
          LEFT JOIN public.parcours_cache_entries AS e
            ON e.version = v.version AND e.cache_key = ANY($2::text[])
          WHERE v.version = $1`,
        [version, keys],
      ));
    } catch {
      // Ne pas exposer les détails du driver, de la base ou de sa connexion.
      throw cacheUnavailable();
    }

    // Une version non importée est une indisponibilité, pas une absence d'arôme.
    if (!rows.length) throw cacheUnavailable();
    const manifest = manifestSchema.safeParse(rows[0].manifest);
    if (!manifest.success) throw cacheInvalid();
    const model = manifest.data.version_modele;
    const choices = manifest.data.parcours_recommande?.choix;
    const guidance = choices ? { choix_recommandes: choices } : {};
    const entries = new Map(rows.map((row) => [row.cache_key, row]));
    for (const candidate of keys) {
      const entry = entries.get(candidate);
      if (!entry) continue;
      const parsed = parcoursRequestSchema.safeParse(entry.demande);
      if (!parsed.success) throw cacheInvalid();
      const stored = normalizeRequest(parsed.data);
      if (keyFor(stored) !== candidate) throw cacheInvalid();
      const ignored = compatible(request, stored);
      if (ignored === null) continue;

      const result = parcoursDataResponseSchema.safeParse(entry.reponse);
      if (!result.success || result.data.version_modele !== model)
        throw cacheInvalid();

      return {
        ...result.data,
        provenance: 'cache',
        cache: ignored.length
          ? { version, statut: 'partiel', champs_ignores: ignored, ...guidance }
          : { version, statut: 'exact', champs_ignores: [] },
      };
    }

    return {
      provenance: 'cache',
      cache: { version, statut: 'absent', champs_ignores: [], ...guidance },
      compris: { type_produit: null, aromes: [], contraintes: [] },
      nb_produits_etudies: 0,
      aromes: [],
      sans_resultat: true,
      remarques: [
        'Aucune réponse précalculée suffisamment adaptée à ces choix n’est disponible. Modifiez votre demande ou demandez conseil à un expert.',
      ],
      version_modele: model,
      attribution: 'Aucune étude de marché effectuée pour cette demande.',
    };
  }
}
