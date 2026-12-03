import {
  BadGatewayException,
  GatewayTimeoutException,
  Inject,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { isPublicDemo } from '../app-mode.js';
import {
  parcoursRequestSchema,
  parcoursDataResponseSchema,
  type ParcoursResponse,
  type ParcoursConfig,
} from '../contracts/parcours.js';
import {
  dataRequestTimedOut,
  getDataApiConfig,
  postDataJson,
} from '../shared/data-http.js';
import { ParcoursCacheService } from './parcours-cache.service.js';

function parcoursTimeout() {
  return new GatewayTimeoutException(
    'Le calcul des recommandations met trop de temps. Réessayez dans un instant.',
  );
}

function rejectUpstreamStatus(status: number): never {
  if (status === 400 || status === 422)
    throw new UnprocessableEntityException(
      'Le service de recommandations n’a pas accepté les choix du parcours.',
    );
  if (status === 504) throw parcoursTimeout();
  if ([401, 403, 429].includes(status) || status >= 500)
    throw new ServiceUnavailableException(
      'Le service de recommandations est momentanément indisponible.',
    );
  throw new BadGatewayException(
    'Le service de recommandations n’a pas pu traiter la demande.',
  );
}

@Injectable()
export class ParcoursService {
  constructor(
    @Inject(ParcoursCacheService)
    private readonly cache: ParcoursCacheService,
  ) {}

  async config(): Promise<ParcoursConfig> {
    if (!isPublicDemo()) return { mode: 'direct' };
    return { mode: 'cache', ...(await this.cache.guide()) };
  }

  async recommend(payload: unknown): Promise<ParcoursResponse> {
    const request = parcoursRequestSchema.safeParse(payload);
    if (!request.success)
      throw new UnprocessableEntityException(
        'Précisez le produit et indiquez au moins un goût pour obtenir des recommandations.',
      );

    if (isPublicDemo()) return this.cache.recommend(request.data);

    let config: ReturnType<typeof getDataApiConfig>;
    try {
      config = getDataApiConfig('parcours');
    } catch {
      throw new InternalServerErrorException(
        'La configuration du service de recommandations est indisponible.',
      );
    }

    const signal = AbortSignal.timeout(config.timeout);
    let response: Response;
    try {
      response = await postDataJson(
        config.url,
        request.data,
        signal,
        config.secret,
      );
    } catch (error) {
      if (dataRequestTimedOut(signal, error)) throw parcoursTimeout();
      throw new ServiceUnavailableException(
        'Le service de recommandations est momentanément indisponible.',
      );
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (dataRequestTimedOut(signal, error)) throw parcoursTimeout();
      if (response.ok)
        throw new BadGatewayException(
          'La réponse du service de recommandations est illisible.',
        );
    }

    if (!response.ok) rejectUpstreamStatus(response.status);
    const result = parcoursDataResponseSchema.safeParse(body);
    if (!result.success)
      throw new BadGatewayException(
        'La réponse du service de recommandations est incomplète.',
      );
    const data = { ...result.data };
    // La provenance est déterminée par Nest, même si Python fournit un champ
    // additionnel du même nom.
    delete data.cache;
    return { ...data, provenance: 'direct' };
  }
}
