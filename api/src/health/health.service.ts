import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import pg from 'pg';
import { isPublicDemo } from '../app-mode.js';
import { PG_POOL } from '../database/database.module.js';

@Injectable()
export class HealthService {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async check() {
    const publicDemo = isPublicDemo();
    try {
      const { rows } = await this.pool.query(
        publicDemo ? 'SELECT 1' : 'SELECT version()',
      );
      return {
        status: 'ok' as const,
        timestamp: new Date().toISOString(),
        db: publicDemo ? 'PostgreSQL' : (rows[0].version as string),
      };
    } catch (error) {
      if (!publicDemo) throw error;
      throw new ServiceUnavailableException('PostgreSQL est indisponible.');
    }
  }
}
