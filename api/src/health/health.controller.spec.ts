import { Test } from '@nestjs/testing';
import { afterEach, vi } from 'vitest';
import { PG_POOL } from '../database/database.module.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;

  const fakePool = {
    query: vi.fn(),
  };

  beforeEach(async () => {
    vi.stubEnv('APP_MODE', 'development');
    fakePool.query.mockReset().mockResolvedValue({
      rows: [{ version: 'PostgreSQL 17.11' }],
    });
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, { provide: PG_POOL, useValue: fakePool }],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('répond à la sonde de vie sans interroger PostgreSQL', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
    expect(fakePool.query).not.toHaveBeenCalled();
  });

  it('vérifie PostgreSQL sans exposer sa version en mode public', async () => {
    vi.stubEnv('APP_MODE', 'public-demo');
    expect(await controller.check()).toMatchObject({
      status: 'ok',
      db: 'PostgreSQL',
    });
    expect(fakePool.query).toHaveBeenCalledWith('SELECT 1');

    fakePool.query.mockRejectedValueOnce(new Error('détail interne'));
    await expect(controller.check()).rejects.toMatchObject({ status: 503 });
  });

  it('returns status, timestamp and db', async () => {
    const res = await controller.check();
    expect(res.status).toBe('ok');
    expect(typeof res.timestamp).toBe('string');
    expect(res.db).toBe('PostgreSQL 17.11');
  });
});
