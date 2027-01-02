import { Injectable, NotFoundException } from '@nestjs/common';

import type { Profile } from '../users/profile.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly users: UsersService) {}

  async view(id: string): Promise<Profile> {
    const profile = await this.users.findProfile(id);
    if (!profile) {
      throw new NotFoundException('This profile does not exist', {
        errorCode: 'PROFILE_NOT_FOUND',
      });
    }
    return profile;
  }
}
