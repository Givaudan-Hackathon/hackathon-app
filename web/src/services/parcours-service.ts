import {
  parcoursConfigSchema,
  parcoursRequestSchema,
  parcoursResponseSchema,
  type ParcoursConfig,
  type ParcoursRequest,
  type ParcoursResponse,
} from '../../../api/src/contracts/parcours.ts';

export async function chargerConfigParcours(
  signal: AbortSignal,
): Promise<ParcoursConfig | null> {
  try {
    const response = await fetch('/api/parcours/config', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    });
    if (!response.ok) return null;
    const result = parcoursConfigSchema.safeParse(await response.json());
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function recommanderAromes(
  input: ParcoursRequest,
  signal: AbortSignal,
): Promise<ParcoursResponse> {
  const request = parcoursRequestSchema.safeParse(input);
  if (!request.success) {
    throw new Error('Choisissez un produit et indiquez au moins un goût.');
  }

  const deadline = AbortSignal.timeout(35_000);
  let response: Response;
  let body: unknown;

  try {
    response = await fetch('/api/parcours', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(request.data),
      signal: AbortSignal.any([signal, deadline]),
    });
    try {
      body = await response.json();
    } catch (error) {
      if (signal.aborted || deadline.aborted) throw error;
      body = null;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    if (deadline.aborted) {
      throw new Error(
        'La recherche prend trop de temps. Vous pouvez réessayer.',
        { cause: error },
      );
    }
    throw new Error(
      'Impossible de joindre le service. Vous pouvez réessayer.',
      {
        cause: error,
      },
    );
  }

  if (!response.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new Error(
      typeof message === 'string'
        ? message.slice(0, 600)
        : 'La recherche est momentanément indisponible. Vous pouvez réessayer.',
    );
  }

  const result = parcoursResponseSchema.safeParse(body);
  if (!result.success) {
    throw new Error(
      'Les recommandations sont incomplètes. Vous pouvez réessayer.',
    );
  }
  return result.data;
}
