import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { HealthController } from './health.controller.js';
import { HealthModule } from './health.module.js';

describe('HealthController', () => {
  it('says that the server is alive', async () => {
    // The testing module builds the feature the same way the real server does,
    // so this also fails when the module forgets to register its controller.
    const moduleRef = await Test.createTestingModule({ imports: [HealthModule] }).compile();

    expect(moduleRef.get(HealthController).live()).toEqual({ status: 'ok' });
  });
});
