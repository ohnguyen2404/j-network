import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { Public } from './public.decorator.js';
import type { RequestWithAccount } from './current-account.decorator.js';
import { SessionCookie } from './session-cookie.js';
import { SessionsService } from './sessions.service.js';

/**
 * Runs before every endpoint and lets only logged-in people through. It is like a protected route
 * in a front-end router, with one big difference: a visitor can't skip this one.
 *
 * BEST PRACTICE: everything is closed unless we open it with @Public(). If it were the other way
 * round, forgetting one decorator would show private data to everyone, and nobody would notice.
 * Here, forgetting it gives an error that we see the first time we try the endpoint.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessionCookie: SessionCookie,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // The note can be on the endpoint or on its controller.
    const isPublic = this.reflector.getAllAndOverride(Public, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAccount>();
    const token = this.sessionCookie.read(request);

    // BEST PRACTICE: ask the database on every request. A session that was ended a second ago, for
    // example by "log out on all devices", then stops working at once.
    const account = token === undefined ? undefined : await this.sessions.findAccount(token);
    if (!account) {
      throw new UnauthorizedException('Please log in first', { errorCode: 'NOT_LOGGED_IN' });
    }

    request.account = account;
    return true;
  }
}
