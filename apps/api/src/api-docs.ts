import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { apiErrorSchema } from './errors/api-error.js';

/**
 * Publishes a page at /api/docs that lists every endpoint and can send real requests.
 *
 * BEST PRACTICE: make the documentation from the code. NestJS reads the controllers and the same
 * Zod schemas that check each request, so the page can't describe fields that don't exist.
 *
 * The description itself (in the standard OpenAPI format) is at /api/docs-json. Tools can read it,
 * for example to write TypeScript types for the web app.
 */
export function setUpApiDocs(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle('J-Network API')
    .setDescription('Everything the J-Network web app can ask the server to do.')
    .setVersion('1.0')
    .addGlobalResponse({
      status: 'default',
      description: 'Every error has this shape',
      standardSchema: apiErrorSchema,
    })
    .build();

  // Passing a function means that the description is made when someone first opens the page,
  // so it doesn't slow down the start of the server.
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}
