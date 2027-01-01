import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';

import { DATABASE, type Database, type Transaction } from '../../database/database.js';
import type { Account } from '../../users/account.js';
import { UsersService } from '../../users/users.service.js';
import { emailSchema, nameSchema } from '../auth.schemas.js';
import { OneTimeTokensService } from '../one-time-tokens.service.js';
import { PasswordsService } from '../passwords.service.js';
import { SecurityEmailsService } from '../security-emails.service.js';
import { SessionsService } from '../sessions.service.js';
import { type GoogleProfile, GoogleSignInFailedException } from './google-client.js';
import { LinkedAccountsService } from './linked-accounts.service.js';

class GoogleAlreadyLinkedException extends ConflictException {
  constructor() {
    super('Your account already has a linked Google account. Unlink it first.', {
      errorCode: 'GOOGLE_ALREADY_LINKED',
    });
  }
}

/** Decides which J-Network account belongs to a Google account. */
@Injectable()
export class GoogleAccountsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly linkedAccounts: LinkedAccountsService,
    private readonly passwords: PasswordsService,
    private readonly securityEmails: SecurityEmailsService,
    private readonly sessions: SessionsService,
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
  ) {}

  /** Finds the account of this person, or creates one. Sign-up and login are the same button. */
  async signIn(profile: GoogleProfile): Promise<Account> {
    // Someone who was here before is found by Google's permanent ID alone. Their email at Google may
    // have changed since then, and that changes nothing here.
    return (await this.linkedAccounts.findByGoogleId(profile.id)) ?? (await this.signUp(profile));
  }

  /**
   * The first visit with this Google account.
   *
   * BEST PRACTICE: be careful when the email already has an account here. Simply logging in to it
   * opens two doors for attackers:
   * - If Google hasn't checked the address, anyone could write yours in their Google account and get
   *   into your J-Network account.
   * - If WE haven't checked it, an attacker can sign up here with your email and wait. When you come
   *   with Google one day, you would share the account with them, because their password still works.
   *   This is called account pre-hijacking.
   *
   * TRADE-OFF: for an address that isn't from Gmail, "verified" means that Google checked it once. It
   * could belong to another person by now. A larger app sends its own email to such an address first.
   */
  private async signUp(profile: GoogleProfile): Promise<Account> {
    if (!profile.emailVerified) {
      throw new ForbiddenException('Please verify your email address at Google first.', {
        errorCode: 'GOOGLE_EMAIL_NOT_VERIFIED',
      });
    }
    const email = emailSchema.safeParse(profile.email).data;
    if (email === undefined) {
      throw new GoogleSignInFailedException();
    }
    const name = toName(profile.name);

    return this.db.transaction(async (transaction) => {
      const account =
        (await this.users.create({ email, name, emailVerifiedAt: new Date() }, transaction)) ??
        (await this.takeOverUnverified(transaction, { email, name }));

      if (!account) {
        // The same person may have signed in twice at the same moment, for example in two tabs. Then
        // the other request has just created the account, and both can use it.
        const linkedMeanwhile = await this.linkedAccounts.findByGoogleId(profile.id, transaction);
        if (linkedMeanwhile) {
          return linkedMeanwhile;
        }
        // The address belongs to someone who proved it to us. They log in the way they always do, and
        // can then link Google. That shows that both accounts are theirs.
        throw new ConflictException('This email already has an account. Log in to link Google.', {
          errorCode: 'EMAIL_ALREADY_USED',
        });
      }

      if (!(await this.linkedAccounts.linkGoogle(account.id, profile.id, transaction))) {
        // This Google account was linked to another person a moment ago. The next try finds them.
        throw new GoogleSignInFailedException();
      }
      return account;
    });
  }

  /** Checks whether this person may link a Google account, before we send them to Google. */
  async prepareLink(account: Account, password: string): Promise<void> {
    await this.passwords.confirm(account.id, password);

    // BEST PRACTICE: link only to an account whose address is verified. Otherwise an attacker could
    // sign up with your email and link their own Google account. When you later take the account over
    // with a new password, their Google login would still open it.
    if (!account.emailVerified) {
      throw new ForbiddenException('Please verify your email address first.', {
        errorCode: 'EMAIL_NOT_VERIFIED',
      });
    }
    if (await this.linkedAccounts.hasGoogle(account.id)) {
      throw new GoogleAlreadyLinkedException();
    }
  }

  /**
   * Links the Google account. Its email may differ from ours, because the person has just proved that
   * both accounts are theirs.
   */
  async link(account: Account, profile: GoogleProfile): Promise<void> {
    if (await this.linkedAccounts.linkGoogle(account.id, profile.id)) {
      this.securityEmails.googleLinked(account);
      return;
    }
    const owner = await this.linkedAccounts.findByGoogleId(profile.id);
    if (owner && owner.id !== account.id) {
      throw new ConflictException('This Google account belongs to another J-Network account.', {
        errorCode: 'GOOGLE_ACCOUNT_USED_BY_SOMEONE_ELSE',
      });
    }
    throw new GoogleAlreadyLinkedException();
  }

  /**
   * BEST PRACTICE: never remove the last way to log in. The password is asked here for two reasons: it
   * shows that the right person is asking, and that they know the one key that is left afterwards.
   */
  async unlink(account: Account, password: string): Promise<void> {
    await this.passwords.confirm(account.id, password);
    if (await this.linkedAccounts.unlinkGoogle(account.id)) {
      this.securityEmails.googleUnlinked(account);
    }
  }

  /**
   * Someone signed up with this address but never proved that it is theirs. Google says that it
   * belongs to the person who is here now, so they get the account, and every way in that the earlier
   * person could have is closed: the password, the sessions and the links in emails.
   */
  private async takeOverUnverified(
    transaction: Transaction,
    person: { email: string; name: string },
  ): Promise<Account | undefined> {
    const account = await this.users.takeOverUnverified(transaction, person);
    if (account) {
      await this.sessions.endAll(account.id, transaction);
      await this.tokens.cancelAll(transaction, account.id);
    }
    return account;
  }
}

/**
 * Brings the name from Google into our own rules. We can't ask the person to correct it here, so an
 * unusable name becomes a neutral one. It is not made from the email, because names are public.
 */
function toName(name = ''): string {
  // The cut can go through the middle of an emoji. \p{Cs} finds such a half, and we remove it.
  const shortened = name
    .trim()
    .slice(0, 100)
    .replace(/\p{Cs}/gu, '');
  return nameSchema.safeParse(shortened).data ?? 'New member';
}
