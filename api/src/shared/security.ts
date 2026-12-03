import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { getDataApiConfig } from './data-http.js';

function integer(name: string, fallback: number, min: number, max: number) {
  const value = process.env[name] ?? String(fallback);
  const result = Number(value);
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(result) ||
    result < min ||
    result > max
  )
    throw new Error(`${name} doit être un entier de ${min} à ${max}.`);
  return result;
}

export function securityConfig(publicDemo: boolean) {
  if (!process.env.DATABASE_URL?.trim())
    throw new Error('DATABASE_URL manquante.');
  if (publicDemo) {
    if (!process.env.PARCOURS_CACHE_VERSION?.trim())
      throw new Error('PARCOURS_CACHE_VERSION manquante.');
  } else {
    getDataApiConfig('parcours');
  }
  const host = publicDemo
    ? '0.0.0.0'
    : (process.env.API_BIND_HOST ?? '127.0.0.1');
  if (!['0.0.0.0', '127.0.0.1', '::1'].includes(host))
    throw new Error('API_BIND_HOST invalide.');
  return {
    host,
    port: integer('PORT', 3000, 1, 65535),
    bodyLimit: integer('API_BODY_LIMIT_BYTES', 32_768, 1024, 131_072),
    windowMs: integer('RATE_LIMIT_WINDOW_MS', 60_000, 1000, 600_000),
    maxRequests: integer('RATE_LIMIT_MAX_REQUESTS', 120, 1, 10_000),
    trustedProxyHops: integer('TRUST_PROXY_HOPS', 0, 0, 5),
  };
}

export type SecurityConfig = ReturnType<typeof securityConfig>;

export function configureHttpSecurity(
  app: NestExpressApplication,
  config: SecurityConfig,
  publicDemo: boolean,
) {
  // Ne pas faire confiance aux en-têtes du navigateur sans topologie proxy vérifiée.
  app.set('trust proxy', config.trustedProxyHops || false);
  app.use(
    helmet({
      contentSecurityPolicy: publicDemo
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'blob:'],
              mediaSrc: ["'self'", 'blob:'],
              connectSrc: ["'self'"],
              fontSrc: ["'self'", 'data:'],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
              upgradeInsecureRequests: null,
            },
          }
        : false,
      strictTransportSecurity: publicDemo ? undefined : false,
    }),
  );
  // Par défaut, plafond commun à l'instance : pas d'IP fournie par le client.
  // Une fois les proxies vérifiés, le limiteur par IP s'ajoute au plafond commun.
  const commonOptions = {
    windowMs: config.windowMs,
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    skip: (req: { path: string }) => req.path === '/health/live',
    message: { error: 'Trop de demandes. Réessayez dans un instant.' },
  };
  app.use(
    '/api',
    rateLimit({
      ...commonOptions,
      identifier: 'api-instance',
      limit: config.trustedProxyHops
        ? config.maxRequests * 3
        : config.maxRequests,
      keyGenerator: () => 'instance',
    }),
  );
  if (config.trustedProxyHops) {
    app.use(
      '/api',
      rateLimit({
        ...commonOptions,
        identifier: 'api-client',
        limit: config.maxRequests,
      }),
    );
  }
  app.useBodyParser('json', { limit: config.bodyLimit });
  app.useBodyParser('urlencoded', { limit: config.bodyLimit, extended: false });
}
