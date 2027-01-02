import { type CookieSerializeOptions, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { parseCookie } from 'cookie';
import type { Request, Response } from 'express';

import type { Env } from '../config/env.schema.js';

/** Writes and reads cookies that hold a secret, always with the same safe settings. */
@Injectable()
export class SecretCookies {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  set(response: Response, name: string, value: string, lifetimeSeconds: number): void {
    this.adapterHost.httpAdapter.setCookie(response, this.fullName(name), value, {
      ...this.options,
      maxAge: lifetimeSeconds,
    });
  }

  /** Asks the browser to delete the cookie. The options must be the same as when it was set. */
  clear(response: Response, name: string): void {
    this.adapterHost.httpAdapter.clearCookie(response, this.fullName(name), this.options);
  }

  /** Returns the value that the browser sent, if there is one. */
  read(request: Request, name: string): string | undefined {
    return parseCookie(request.headers.cookie ?? '')[this.fullName(name)];
  }

  /**
   * BEST PRACTICE: start the name with "__Host-" in production. The browser then accepts the cookie
   * only over HTTPS and only from exactly our address. A site on a neighbouring address, such as
   * "other.example.com" beside "app.example.com", can't plant a cookie with this name.
   */
  private fullName(name: string): string {
    return this.isProduction ? `__Host-${name}` : name;
  }

  private get options(): CookieSerializeOptions {
    return {
      // BEST PRACTICE: hide secret cookies from JavaScript. If an attacker manages to run a script
      // on our page, it can't read the login token and send it away. The web app doesn't need to read it:
      // the browser adds the cookie to each request by itself. This is why we don't use
      // localStorage, which every script on the page can read.
      httpOnly: true,

      // BEST PRACTICE: send the cookie only over HTTPS, so nobody on the same Wi-Fi can read it.
      // Your own computer has no HTTPS, and Safari would then refuse the cookie.
      secure: this.isProduction,

      // BEST PRACTICE: don't send the cookie with requests that other websites make in secret.
      // "lax" still sends it when someone follows a link to J-Network, so they arrive logged in.
      sameSite: 'lax',

      path: '/',
    };
  }

  private get isProduction(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) === 'production';
  }
}
