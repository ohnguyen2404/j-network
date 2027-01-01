import { Injectable } from '@nestjs/common';
import type { Response } from 'express';

import { SecretCookies } from '../secret-cookies.js';
import type { GoogleAttempt } from './google-client.js';

const NAME = 'google-attempt';
const LIFETIME_SECONDS = 10 * 60;

/**
 * Remembers the secret values of a sign-in while the person is at Google.
 *
 * BEST PRACTICE: tie the values to the browser that started, with a cookie. If we only kept a list of
 * valid values on the server, an attacker could start a sign-in and let your browser finish it.
 *
 * "SameSite=Lax" matters here. Coming back from Google is a visit from another website, and with
 * "Strict" the browser would hold the cookie back.
 *
 * TRADE-OFF: there is one cookie, so there is one try at a time. When someone starts in two tabs,
 * only the newest works, and the other one asks them to try again.
 */
@Injectable()
export class GoogleAttemptCookie {
  constructor(private readonly cookies: SecretCookies) {}

  set(response: Response, attempt: GoogleAttempt): void {
    const value = Buffer.from(JSON.stringify(attempt)).toString('base64url');
    this.cookies.set(response, NAME, value, LIFETIME_SECONDS);
  }
}
