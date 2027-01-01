import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BackgroundTasks } from './background-tasks.js';

describe('BackgroundTasks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not wait for a task, but waits for it before the server stops', async () => {
    const tasks = new BackgroundTasks();
    let finish = (): void => undefined;
    let isStopped = false;

    tasks.run('a slow task', () => new Promise((resolve) => (finish = resolve)));
    const stopping = tasks.onApplicationShutdown().then(() => (isStopped = true));
    await new Promise(setImmediate);
    expect(isStopped).toBe(false);

    finish();
    await expect(stopping).resolves.toBe(true);
  });

  it('logs the error of a task and goes on', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const tasks = new BackgroundTasks();

    tasks.run('a broken task', () => Promise.reject(new Error('no connection')));
    await tasks.whenIdle();

    expect(logError).toHaveBeenCalledExactlyOnceWith(
      'Failed: a broken task',
      expect.stringContaining('no connection'),
    );
  });
});
