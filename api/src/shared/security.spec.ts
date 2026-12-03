import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, vi } from 'vitest';
import { isPublicDemo } from '../app-mode.js';
import { getDataApiConfig, postDataJson } from './data-http.js';
import { ErrorFilter } from './error.filter.js';
import { configureHttpSecurity, securityConfig } from './security.js';

@Controller()
class SecurityTestController {
  @Get('health/live')
  live() {
    return { status: 'ok' };
  }
  @Post('parcours')
  post(@Body() body: unknown) {
    return body;
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Configuration de sécurité', () => {
  it('exige le mode public en production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_MODE', undefined);
    expect(() => isPublicDemo()).toThrow();
    vi.stubEnv('APP_MODE', 'public-demo');
    expect(isPublicDemo()).toBe(true);
  });

  it('ne réclame pas le secret Data en mode public, mais exige le cache', () => {
    vi.stubEnv('DATABASE_URL', 'postgres://app:app@localhost/app');
    vi.stubEnv('PARCOURS_CACHE_VERSION', undefined);
    vi.stubEnv('DATA_API_SECRET', undefined);
    expect(() => securityConfig(true)).toThrow('PARCOURS_CACHE_VERSION');
    vi.stubEnv('PARCOURS_CACHE_VERSION', 'version-test');
    expect(securityConfig(true).bodyLimit).toBe(32768);
    vi.stubEnv('RATE_LIMIT_WINDOW_MS', '0');
    expect(() => securityConfig(true)).toThrow('RATE_LIMIT_WINDOW_MS');
  });

  it('exige un secret Data valide et une connexion distante sous HTTPS', async () => {
    vi.stubEnv('DATA_API_BASE_URL', 'http://data:8000');
    vi.stubEnv('DATA_API_SECRET', undefined);
    expect(() => getDataApiConfig('parcours')).toThrow('DATA_API_SECRET');
    const secret = 'a'.repeat(64);
    vi.stubEnv('DATA_API_SECRET', secret);
    vi.stubEnv('DATA_API_BASE_URL', 'http://example.test');
    expect(() => getDataApiConfig('parcours')).toThrow('HTTPS');
    vi.stubEnv('DATA_API_BASE_URL', 'https://example.test');
    const config = getDataApiConfig('parcours');
    expect(config.url).toBe('https://example.test/parcours');
    const fetchMock = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal('fetch', fetchMock);
    await postDataJson(
      config.url,
      {},
      AbortSignal.timeout(1000),
      config.secret,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      config.url,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${secret}` }),
        redirect: 'error',
      }),
    );
  });
});

describe('Protections HTTP NestJS', () => {
  it('limite les requêtes API, préserve la sonde et renvoie les en-têtes de sécurité', async () => {
    const module = await Test.createTestingModule({
      controllers: [SecurityTestController],
    }).compile();
    const app = module.createNestApplication<NestExpressApplication>();
    configureHttpSecurity(
      app,
      {
        host: '127.0.0.1',
        port: 3000,
        bodyLimit: 1024,
        windowMs: 60000,
        maxRequests: 2,
        trustedProxyHops: 0,
      },
      true,
    );
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new ErrorFilter());
    await app.init();
    try {
      const http = app.getHttpServer();
      const result = await request(http)
        .post('/api/parcours')
        .send({ fruit: 'mangue' })
        .expect(201);
      expect(result.headers['content-security-policy']).toContain(
        "media-src 'self' blob:",
      );
      expect(result.headers['x-content-type-options']).toBe('nosniff');
      expect(result.headers['x-powered-by']).toBeUndefined();
      await request(http)
        .post('/api/parcours')
        .send({ text: 'a'.repeat(2000) })
        .expect(413)
        .expect({ error: 'Requête trop volumineuse.' });
      const limited = await request(http)
        .post('/api/parcours')
        .send({})
        .expect(429);
      expect(limited.body).toEqual({
        error: 'Trop de demandes. Réessayez dans un instant.',
      });
      expect(limited.headers['retry-after']).toBeDefined();
      await request(http).get('/api/health/live').expect(200);
    } finally {
      await app.close();
    }
  });
});
