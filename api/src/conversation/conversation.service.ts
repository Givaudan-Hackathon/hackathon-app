import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isPublicDemo } from '../app-mode.js';
import { snapshotSchema } from '../contracts/conversation.js';
import {
  dataRequestTimedOut,
  getDataApiConfig,
  postDataJson,
} from '../shared/data-http.js';
import { ConversationRequestDto } from './dto/conversation-request.dto.js';

@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  async relayToPython(
    payload: ConversationRequestDto,
  ): Promise<Record<string, unknown>> {
    if (isPublicDemo()) {
      throw new ServiceUnavailableException(
        'Le parcours de démonstration est en cours de préparation.',
      );
    }
    let config: ReturnType<typeof getDataApiConfig>;
    try {
      config = getDataApiConfig('conversation');
    } catch {
      throw new HttpException(
        { error: 'La configuration de l’assistant est indisponible.' },
        500,
      );
    }
    const message = payload.message?.trim() || '';
    const pisteId = payload.piste_id?.trim() || null;
    if ((!message && !pisteId) || message.length > 500)
      throw new HttpException(
        {
          error:
            'Décrivez votre besoin en 1 à 500 caractères ou choisissez une piste.',
        },
        400,
      );

    const signal = AbortSignal.timeout(config.timeout);
    let response: Response;
    try {
      response = await postDataJson(
        config.url,
        {
          session_id: payload.session_id || null,
          message,
          piste_id: pisteId,
          ...(payload.guidage !== undefined
            ? { guidage: payload.guidage }
            : {}),
        },
        signal,
        config.secret,
      );
    } catch (error) {
      if (dataRequestTimedOut(signal, error))
        throw new HttpException(
          {
            error:
              'L’assistant met trop de temps à répondre. Réessayez dans un instant.',
          },
          504,
        );
      this.logger.warn('Service Data injoignable.');
      throw new HttpException(
        {
          error:
            'L’assistant est momentanément indisponible. Votre projet est conservé.',
        },
        503,
      );
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      if (dataRequestTimedOut(signal, error))
        throw new HttpException(
          {
            error:
              'L’assistant met trop de temps à répondre. Réessayez dans un instant.',
          },
          504,
        );
      if (!response.ok && response.status >= 500)
        throw new HttpException(
          { error: 'L’assistant est momentanément indisponible.' },
          response.status === 504 ? 504 : 503,
        );
      throw new HttpException(
        { error: 'La réponse de l’assistant est illisible. Réessayez.' },
        502,
      );
    }
    if (!response.ok) {
      this.logger.warn(`Service Data HTTP ${response.status}.`);
      if ([400, 422].includes(response.status))
        throw new HttpException(
          {
            error:
              'Le message ou la piste n’a pas été accepté. Précisez votre projet ou choisissez une piste encore proposée.',
          },
          422,
        );
      if (response.status === 504)
        throw new HttpException(
          { error: 'L’assistant met trop de temps à répondre.' },
          504,
        );
      if (response.status >= 500 || [401, 403, 429].includes(response.status))
        throw new HttpException(
          {
            error:
              'L’assistant est momentanément indisponible. Réessayez dans un instant.',
          },
          503,
        );
      throw new HttpException(
        { error: 'Le service de l’assistant n’a pas pu traiter la demande.' },
        502,
      );
    }
    if (!snapshotSchema.safeParse(data).success)
      throw new HttpException(
        { error: 'La réponse de l’assistant est incomplète. Réessayez.' },
        502,
      );
    return data as Record<string, unknown>;
  }
}
