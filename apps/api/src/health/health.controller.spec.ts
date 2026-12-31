import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DATABASE } from '../database/database.js';
import { HealthController } from './health.controller.js';

// A unit test checks one class alone, so it gets a fake database and is very fast.
const execute = vi.fn<() => Promise<unknown>>();

async function createController(): Promise<HealthController> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: DATABASE, useValue: { execute } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('is alive, even when the database is down', async () => {
    execute.mockRejectedValue(new Error('connection refused'));
    const controller = await createController();

    expect(controller.live()).toEqual({ status: 'ok' });
  });

  it('is ready when the database answers', async () => {
    execute.mockResolvedValue({});
    const controller = await createController();

    await expect(controller.ready({ timeoutMs: 100 })).resolves.toEqual({ status: 'ok' });
  });

  it('is not ready when the database fails, and keeps the reason private', async () => {
    execute.mockRejectedValue(new Error('password authentication failed for user "j_network"'));
    const controller = await createController();

    await expect(controller.ready({ timeoutMs: 100 })).rejects.toThrow(
      new ServiceUnavailableException('The database does not answer'),
    );
  });

  it('is not ready when the database gives no answer in time', async () => {
    execute.mockReturnValue(new Promise(() => {}));
    const controller = await createController();

    await expect(controller.ready({ timeoutMs: 100 })).rejects.toThrow(ServiceUnavailableException);
  });
});
