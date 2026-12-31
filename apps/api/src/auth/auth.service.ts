import { ConflictException, Injectable } from '@nestjs/common';

import type { Account } from '../users/account.js';
import { UsersService } from '../users/users.service.js';
import type { SignUp } from './auth.schemas.js';
import { PasswordHasher } from './password-hasher.js';

/**
 * The rules of accounts. The controller knows about HTTP, this class knows what must happen, and
 * UsersService knows the database.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /**
   * TRADE-OFF: "this email already has an account" is clear for honest people, but it also lets a
   * stranger find out who uses J-Network. An app where that is a secret, such as a health service,
   * always answers "check your inbox" and explains the rest in the email. We limit how often one
   * visitor can try instead.
   */
  async signUp({ email, password, name }: SignUp): Promise<Account> {
    const passwordHash = await this.passwordHasher.hash(password);
    const account = await this.users.create({ email, name, passwordHash });

    if (!account) {
      throw new ConflictException('This email already has an account', {
        errorCode: 'EMAIL_ALREADY_USED',
      });
    }
    return account;
  }
}
