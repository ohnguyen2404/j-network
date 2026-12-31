import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { AuthService } from '../src/auth/auth.service.js';

const password = 'four random words here';

/** Creates an account that logIn() can use. */
export async function createAccount(app: INestApplication, email: string): Promise<void> {
  await app.get(AuthService).signUp({ email, password, name: email.split('@')[0] ?? email });
}

/** Logs in like a browser and returns the cookie to send with the next requests. */
export async function logIn(app: INestApplication, email: string): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password });
  const cookie = response.headers['set-cookie']?.[0]?.split(';')[0];
  if (cookie === undefined) {
    throw new Error(`The login of ${email} failed with status ${response.status}`);
  }
  return cookie;
}
