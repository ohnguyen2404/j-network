import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import type { GoogleStandIn } from './google-stand-in.js';

/** Keeps the cookies of our server between requests, as the browser of one person does. */
export class GoogleBrowser {
  private readonly agent: ReturnType<typeof request.agent>;

  constructor(app: INestApplication) {
    this.agent = request.agent(app.getHttpServer());
  }

  /** Clicks "Sign in with Google" and returns the address at Google. */
  async start(): Promise<string> {
    const response = await this.agent.get('/api/auth/google');
    return response.headers.location ?? '';
  }

  /** Follows Google's redirect back to our server. A test can send a cookie of its own. */
  async comeBack(callbackUrl: URL, cookie?: string): Promise<request.Response> {
    const visit = this.agent.get(callbackUrl.pathname + callbackUrl.search);
    return cookie === undefined ? visit : visit.set('Cookie', cookie);
  }

  /** The whole way: to Google, "Continue", and back. */
  async signIn(google: GoogleStandIn): Promise<request.Response> {
    return this.comeBack(google.approve(await this.start()));
  }

  /** Who our server thinks this person is. */
  async me(): Promise<request.Response> {
    return this.agent.get('/api/auth/me');
  }

  /** Logs in with the password that createAccount() uses. */
  async logIn(email: string): Promise<void> {
    await this.post('login', { email, password: 'four random words here' });
  }

  async get(path: string): Promise<request.Response> {
    return this.agent.get(`/api/auth/${path}`);
  }

  async post(path: string, body: object = {}): Promise<request.Response> {
    return this.agent.post(`/api/auth/${path}`).send(body);
  }
}
