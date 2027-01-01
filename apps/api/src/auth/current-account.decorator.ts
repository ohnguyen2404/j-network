import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import type { Account } from '../users/account.js';

/** A request after SessionGuard has found out who sent it. */
export interface RequestWithAccount extends Request {
  account?: Account;
}

/**
 * Gives an endpoint the account of the person who is logged in:
 *
 *   me(@CurrentAccount() account: Account) {}
 *
 * BEST PRACTICE: take "who is asking" only from the session. If an endpoint read a user ID from
 * the body or the address, anyone could write someone else's ID there and act as that person.
 */
export const CurrentAccount = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { account } = context.switchToHttp().getRequest<RequestWithAccount>();
  if (!account) {
    // This is a mistake in our code, not in the request.
    throw new Error('@CurrentAccount() can not be used on a @Public() endpoint');
  }
  return account;
});
