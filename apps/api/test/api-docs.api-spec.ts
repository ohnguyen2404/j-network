import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { createTestApp } from './create-test-app.js';

describe('API documentation', () => {
  let app: NestExpressApplication;

  afterEach(async () => {
    await app.close();
  });

  it('describes the endpoints with the schemas from the code', async () => {
    app = await createTestApp();

    const page = await request(app.getHttpServer()).get('/api/docs');
    const description = await request(app.getHttpServer()).get('/api/docs-json');

    expect(page.status).toBe(200);
    expect(page.text).toContain('swagger-ui');
    expect(description.body).toMatchObject({
      paths: {
        '/api/health/ready': {
          get: {
            parameters: [{ name: 'timeoutMs', in: 'query', required: false }],
            responses: {
              200: {
                content: {
                  'application/json': { schema: { properties: { status: expect.anything() } } },
                },
              },
              default: {
                content: {
                  'application/json': { schema: { properties: { code: { type: 'string' } } } },
                },
              },
            },
          },
        },
      },
    });
  });

  it.each(['/api/docs', '/api/docs-json', '/api/docs-yaml'])(
    'does not publish %s in production',
    async (path) => {
      app = await createTestApp({ environment: 'production' });

      const response = await request(app.getHttpServer()).get(path);

      expect(response.status).toBe(404);
    },
  );
});
