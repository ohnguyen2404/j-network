import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  type OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';

import type { Account } from '../users/account.js';
import { UsersService } from '../users/users.service.js';
import type { Login, LoginMethods, SignUp } from './auth.schemas.js';
import { EmailVerificationService } from './email-verification.service.js';
import { LinkedAccountsService } from './google/linked-accounts.service.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionsService } from './sessions.service.js';

/**
 * The rules of accounts. The controller knows about HTTP, this class knows what must happen, and
 * UsersService knows the database.
 */
@Injectable()
export class AuthService implements OnModuleInit {
  /** The hash of a password that nobody knows. See login(). */
  private unknownUserHash = '';

  constructor(
    private readonly users: UsersService,
    private readonly emailVerification: EmailVerificationService,
    private readonly linkedAccounts: LinkedAccountsService,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: SessionsService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unknownUserHash = await this.passwordHasher.hash(randomUUID());
  }

  /**
   * TRADE-OFF: "this email already has an account" is clear for honest people, but it also lets a
   * stranger find out who uses J-Network. An app where that is a secret, such as a health service,
   * always answers "check your inbox" and explains the rest in the email. We limit how often one
   * visitor can try instead (rate-limits.ts).
   */
  async signUp({ email, password, name }: SignUp): Promise<Account> {
    const passwordHash = await this.passwordHasher.hash(password);
    const account = await this.users.create({ email, name, passwordHash });

    if (!account) {
      throw new ConflictException('This email already has an account', {
        errorCode: 'EMAIL_ALREADY_USED',
      });
    }
    this.emailVerification.sendLink(account);
    return account;
  }

  /**
   * Checks the password and starts a session. Returns the account and the token of the session.
   *
   * BEST PRACTICE: always start a new session with a new token, and never continue one that the
   * browser already had. Otherwise an attacker could put their own token in someone's browser and
   * wait until that person logs in with it ("session fixation").
   */
  async login({ email, password }: Login): Promise<{ account: Account; token: string }> {
    const user = await this.users.findForLogin(email);

    // BEST PRACTICE: do the same slow work when the email is unknown. If we answered at once, an
    // attacker could measure the time and learn which emails have an account. The same happens for
    // people who have no password because they use Google.
    const passwordHash = user?.passwordHash ?? this.unknownUserHash;
    const isCorrect = await this.passwordHasher.verify(passwordHash, password);

    // BEST PRACTICE: one message for both mistakes. "Wrong password" would tell a stranger that
    // the email does have an account.
    if (!user || !isCorrect) {
      throw new UnauthorizedException('The email or the password is wrong', {
        errorCode: 'WRONG_EMAIL_OR_PASSWORD',
      });
    }

    const token = await this.sessions.create(user.account.id);
    return { account: user.account, token };
  }

  async findLoginMethods(userId: string): Promise<LoginMethods> {
    const [passwordHash, google] = await Promise.all([
      this.users.findPasswordHash(userId),
      this.linkedAccounts.hasGoogle(userId),
    ]);
    return { password: passwordHash !== null, google };
  }
}
