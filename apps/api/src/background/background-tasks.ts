import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';

import { describeError } from '../errors/describe-error.js';

/**
 * Runs work that a request starts but doesn't wait for, such as sending an email.
 *
 * BEST PRACTICE: don't let a visitor wait for another company's server. If the mail server is slow
 * or down, signing up still works, and only the email is late or missing.
 *
 * TRADE-OFF: the tasks live in the memory of this server. If it crashes, or a task fails, the work
 * is lost, and the person must ask for a new email. A larger app saves each task in a queue, for
 * example in Redis, and tries again until it succeeds.
 */
@Injectable()
export class BackgroundTasks implements OnApplicationShutdown {
  private readonly logger = new Logger(BackgroundTasks.name);
  private readonly running = new Set<Promise<void>>();

  /** Starts the task and returns at once. "name" is for the log, so it must not be private. */
  run(name: string, task: () => Promise<void>): void {
    const promise = task()
      // BEST PRACTICE: always handle the error of work that nobody waits for. Node.js stops the whole
      // server when a promise fails and no code looks at it.
      .catch((error: unknown) => this.logger.error(`Failed: ${name}`, describeError(error)))
      .finally(() => this.running.delete(promise));
    this.running.add(promise);
  }

  /** Waits until nothing is running any more. */
  async whenIdle(): Promise<void> {
    while (this.running.size > 0) {
      // oxlint-disable-next-line no-await-in-loop -- a task can start another one while we wait
      await Promise.all(this.running);
    }
  }

  // BEST PRACTICE: finish the started work before the server stops. Otherwise each deployment could
  // lose a few emails. At this point no new requests arrive, and the database is still connected.
  async onApplicationShutdown(): Promise<void> {
    await this.whenIdle();
  }
}
