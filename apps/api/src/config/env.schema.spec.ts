import { describe, expect, it } from 'vitest';

import { envSchema } from './env.schema.js';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/app',
  WEB_URL: 'http://localhost:5173',
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'no-reply@example.com',
  GOOGLE_CLIENT_ID: 'an-id',
  GOOGLE_CLIENT_SECRET: 'a-secret',
  GOOGLE_REDIRECT_URL: 'http://localhost:3000/api/auth/google/callback',
};

describe('envSchema', () => {
  it('accepts valid settings and turns the port into a number', () => {
    expect(envSchema.parse(validEnv)).toEqual({
      ...validEnv,
      PORT: 3000,
      HOST: '127.0.0.1',
    });
  });

  it.each(Object.keys(validEnv))('rejects settings without %s', (name) => {
    const result = envSchema.safeParse({ ...validEnv, [name]: undefined });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[name]]);
  });

  it.each(['', 'abc', '0', '70000', '30.5'])('rejects the port "%s"', (port) => {
    expect(envSchema.safeParse({ ...validEnv, PORT: port }).success).toBe(false);
  });

  it('rejects a URL that is not for PostgreSQL, without showing the password', () => {
    const result = envSchema.safeParse({ ...validEnv, DATABASE_URL: 'mysql://user:secret@db/app' });

    expect(result.success).toBe(false);
    expect(result.error?.message).not.toContain('secret');
  });
});
