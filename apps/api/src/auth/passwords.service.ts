import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';

import { UsersService } from '../users/users.service.js';
import { PasswordHasher } from './password-hasher.js';

/** What people do with their password while they are logged in. */
@Injectable()
export class PasswordsService {
  constructor(
    private readonly passwordHasher: PasswordHasher,
    private readonly users: UsersService,
  ) {}

  /**
   * Makes sure that the person who is logged in also knows the password.
   *
   * BEST PRACTICE: ask for the password again before a change that decides who can get in. Someone who
   * finds an open laptop has the session, but not the password. Without this question, they could
   * link their own Google account in a minute and come back whenever they like.
   */
  async confirm(userId: string, password: string): Promise<void> {
    const passwordHash = await this.users.findPasswordHash(userId);
    if (passwordHash === null) {
      throw new ConflictException('Your account has no password yet. Please choose one first.', {
        errorCode: 'NO_PASSWORD',
      });
    }
    if (!(await this.passwordHasher.verify(passwordHash, password))) {
      // Not 401: that means "log in first", and the web app would show the login page.
      throw new ForbiddenException('The password is wrong', { errorCode: 'WRONG_PASSWORD' });
    }
  }
}
