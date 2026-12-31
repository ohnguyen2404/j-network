import { describe, expect, it } from 'vitest';

import { envSchema } from './env.schema.js';

const validEnv = { NODE_ENV: 'development', PORT: '3000' };

describe('envSchema', () => {
  it('accepts valid settings and turns the port into a number', () => {
    expect(envSchema.parse(validEnv)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      HOST: '127.0.0.1',
    });
  });

  it.each(['NODE_ENV', 'PORT'])('rejects settings without %s', (name) => {
    const result = envSchema.safeParse({ ...validEnv, [name]: undefined });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[name]]);
  });

  it.each(['', 'abc', '0', '70000', '30.5'])('rejects the port "%s"', (port) => {
    expect(envSchema.safeParse({ ...validEnv, PORT: port }).success).toBe(false);
  });
});
