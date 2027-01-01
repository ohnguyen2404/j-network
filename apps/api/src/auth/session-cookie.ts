import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

import { SecretCookies } from './secret-cookies.js';
import { SESSION_LIFETIME_SECONDS } from './sessions.service.js';

const NAME = 'session';

/** The cookie that carries the session token between the browser and the server. */
@Injectable()
export class SessionCookie {
  constructor(private readonly cookies: SecretCookies) {}

  set(response: Response, token: string): void {
    this.cookies.set(response, NAME, token, SESSION_LIFETIME_SECONDS);
  }

  clear(response: Response): void {
    this.cookies.clear(response, NAME);
  }

  /** Returns the token that the browser sent, if there is one. */
  read(request: Request): string | undefined {
    return this.cookies.read(request, NAME);
  }
}
