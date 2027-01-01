import { type ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  normalizeIp,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';

import type { RequestWithAccount } from './current-account.decorator.js';

const MINUTE = 60_000;

/**
 * BEST PRACTICE: limit how often someone can try to log in or sign up. Without a limit, a program
 * could try thousands of passwords, or create thousands of accounts. Each try also costs us a slow
 * password hash, so many tries at once would make the server slow for everyone.
 *
 * Two limits work together at login:
 * - "address" counts all tries from one network address (IP). It stops someone who tries one
 *   common password on many accounts. It is higher, because a whole office can share one address.
 * - "account" counts the tries from one address on one email. It stops someone who tries many
 *   passwords on one account.
 *
 * TRADE-OFF: we don't count all tries on one email from every address together. That would also
 * stop an attacker with many addresses, but anyone could then lock you out of your own account by
 * typing wrong passwords. Larger apps count them and ask for an extra step, such as a captcha.
 *
 * TRADE-OFF: the counters are in the memory of this server. They start again at zero after a
 * restart, and two copies of the server would count separately. Redis solves both in step 4.
 *
 * The address is the one that connects to us. In production that will be Caddy, for every visitor,
 * so the pull request that adds Caddy must also set Express's "trust proxy". Until then, we ignore
 * the X-Forwarded-For header, because anyone can write any address in it.
 */
export const rateLimits: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'address', limit: 50, ttl: 15 * MINUTE, blockDuration: 0 },
    {
      name: 'account',
      limit: 10,
      ttl: 15 * MINUTE,
      // 0 means: no extra punishment. The next try is possible when the oldest one is 15 minutes old.
      blockDuration: 0,
      // normalizeIp() treats a whole IPv6 network as one address, as the "address" limit does.
      // Otherwise one home connection could use a new address for every try.
      getTracker: (request) => `${normalizeIp(String(request.ip))} ${readEmail(request.body)}`,
    },
  ],
  // The guard below sends one standard header instead.
  setHeaders: false,
};

/** Sign-up has only the "address" limit, and a lower one: few people need many accounts. */
export const SIGN_UP_LIMIT = { address: { limit: 10, ttl: 60 * MINUTE } };

/** For endpoints that send an email. Each one costs us a little and can annoy someone. */
export const EMAIL_LIMIT = { address: { limit: 10, ttl: 60 * MINUTE } };

/** The "account" limit counts the typed email, whether it has an account or not. */
export const FORGOT_PASSWORD_LIMIT = { ...EMAIL_LIMIT, account: { limit: 5, ttl: 60 * MINUTE } };

/**
 * For endpoints that ask for the password again, when someone is already logged in. Here we can count
 * by account, from every address together: only someone with an open session can reach the limit, so
 * a stranger can't lock anyone out.
 */
export const CONFIRM_PASSWORD_LIMIT = {
  account: {
    limit: 10,
    ttl: 15 * MINUTE,
    // SessionGuard runs before this guard and has already found the account.
    getTracker: (_request: unknown, context: ExecutionContext) =>
      String(context.switchToHttp().getRequest<RequestWithAccount>().account?.id),
  },
};

/**
 * Guards run before the validation, so the body can be anything here. The email gets the same form
 * as in the login itself. Otherwise "An@example.com" and "an@example.com" would count separately.
 */
function readEmail(body: unknown): string {
  const result = z.object({ email: z.string().trim().toLowerCase() }).safeParse(body);
  return result.success ? result.data.email : '';
}

/** Stops a request that is over a limit, before the slow password check starts. */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    { timeToBlockExpire }: ThrottlerLimitDetail,
  ): Promise<void> {
    // BEST PRACTICE: say when to try again, in the standard header. The web app can show "try again
    // in 5 minutes", and well-made programs wait by themselves.
    context.switchToHttp().getResponse<Response>().setHeader('Retry-After', timeToBlockExpire);

    throw new HttpException(
      'Too many tries. Please wait and try again.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
