import { DrizzleQueryError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';

import { describeError } from './describe-error.js';

describe('describeError', () => {
  it('shows the SQL and the reason of a failed query, but not its values', () => {
    const error = new DrizzleQueryError(
      'insert into users (email) values ($1)',
      ['private@example.com'],
      new Error('the connection was lost'),
    );

    const text = describeError(error);

    expect(text).toContain('insert into users (email) values ($1)');
    expect(text).toContain('the connection was lost');
    expect(text).not.toContain('private@example.com');
  });

  it('shows where a normal error happened', () => {
    expect(describeError(new Error('oops'))).toMatch(/oops[\s\S]*describe-error\.spec/);
  });
});
