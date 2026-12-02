import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express } from 'express';
import { isPublicDemo } from './app-mode.js';
import { AppModule, CoreModule } from './app.module.js';
import { ErrorFilter } from './shared/error.filter.js';

// Charge api/.env avant toute lecture de process.env.
// npm -w api place le cwd à /workspace/api, donc loadEnvFile() trouve bien api/.env.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

async function bootstrap() {
  const publicDemo = isPublicDemo();
  const app = await NestFactory.create<NestExpressApplication>(
    publicDemo ? CoreModule : AppModule,
  );

  if (publicDemo) {
    const web = new URL('../../web/dist/', import.meta.url);
    const index = fileURLToPath(new URL('index.html', web));
    if (!existsSync(index))
      throw new Error('Le build React est requis pour le mode public-demo.');

    app.useStaticAssets(fileURLToPath(new URL('assets/', web)), {
      prefix: '/assets',
      index: false,
      redirect: false,
      immutable: true,
      maxAge: '1y',
      setHeaders: (response, path) => {
        // Les ressources du compositeur conservent leur nom entre les versions.
        // Seuls les bundles et les imports Vite à URL hachée sont immuables.
        if (path.startsWith(fileURLToPath(new URL('assets/composer/', web))))
          response.setHeader(
            'Cache-Control',
            'public, max-age=0, must-revalidate',
          );
      },
    });
    const http: Express = app.getHttpAdapter().getInstance();
    http.get('/', (_request, response) => {
      response.sendFile(index);
    });
    http.get('/favicon.svg', (_request, response) => {
      response.sendFile(fileURLToPath(new URL('favicon.svg', web)));
    });
  }

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new ErrorFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const port = process.env.PORT ?? 3000;
  if (publicDemo) await app.listen(port, '0.0.0.0');
  else await app.listen(port);
}
await bootstrap();
