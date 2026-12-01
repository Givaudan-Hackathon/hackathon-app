import { Module, Global } from '@nestjs/common';
import pg from 'pg';
import { isPublicDemo } from '../app-mode.js';

export const PG_POOL = 'PG_POOL';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): pg.Pool => {
        const { DATABASE_URL } = process.env;
        if (!DATABASE_URL) {
          throw new Error(
            'DATABASE_URL manquante : copier api/.env.example dans api/.env.',
          );
        }
        const publicDemo = isPublicDemo();
        let connectionString = DATABASE_URL;
        if (publicDemo) {
          const url = URL.parse(DATABASE_URL);
          if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)) {
            throw new Error('DATABASE_URL doit être une URL PostgreSQL.');
          }
          url.searchParams.set('sslmode', 'verify-full');
          connectionString = url.href;
        }

        const pool = new pg.Pool({
          connectionString,
          ...(publicDemo
            ? {
                max: 5,
                connectionTimeoutMillis: 5_000,
                statement_timeout: 5_000,
                query_timeout: 6_000,
              }
            : {}),
        });
        pool.on('error', (error) => {
          if (publicDemo) {
            console.error('Connexion PostgreSQL interrompue.');
          } else {
            console.error('Connexion PostgreSQL :', error);
          }
        });
        return pool;
      },
    },
  ],
  exports: [PG_POOL],
})
export class DatabaseModule {}
