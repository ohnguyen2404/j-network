import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { Account } from '../users/account.js';
import type { Profile } from '../users/profile.js';
import { UsersService } from '../users/users.service.js';
import type { EditProfile } from './profiles.schemas.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly users: UsersService) {}

  async view(id: string): Promise<Profile> {
    return orNotFound(await this.users.findProfile(id));
  }

  /**
   * BEST PRACTICE: check on the server that the thing someone changes is theirs. Being logged in
   * only says who you are (authentication). What you may do is a second question (authorization),
   * and the guard doesn't answer it. Hiding the "Edit" button in the web app is not a check: anyone
   * can send this request with another person's ID. Forgetting this is one of the most common
   * security mistakes in APIs, known as "broken object level authorization".
   *
   * The check is here and not in the controller, so it also holds if other code edits a profile.
   */
  async edit(account: Account, id: string, changes: EditProfile): Promise<Profile> {
    if (id !== account.id) {
      throw new ForbiddenException('You can only edit your own profile', {
        errorCode: 'NOT_YOUR_PROFILE',
      });
    }
    return orNotFound(await this.users.rename(id, changes.name));
  }
}

function orNotFound(profile: Profile | undefined): Profile {
  if (!profile) {
    throw new NotFoundException('This profile does not exist', { errorCode: 'PROFILE_NOT_FOUND' });
  }
  return profile;
}
