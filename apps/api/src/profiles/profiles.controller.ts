import { Body, Controller, Get, Header, Param, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentAccount } from '../auth/current-account.decorator.js';
import { apiErrorSchema } from '../errors/api-error.js';
import type { Account } from '../users/account.js';
import { type Profile, profileSchema } from '../users/profile.js';
import {
  type EditProfile,
  editProfileSchema,
  type ProfileAddress,
  profileAddressSchema,
} from './profiles.schemas.js';
import { ProfilesService } from './profiles.service.js';

/** There is no @Public() here, so only people who are logged in can see profiles. */
@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get(':id')
  // Like "me": after logging out on a shared computer, the browser must not show it from its memory.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'View the profile of a person' })
  @ApiOkResponse({ description: 'The public profile', standardSchema: profileSchema })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED: the ID is not a UUID',
    standardSchema: apiErrorSchema,
  })
  @ApiUnauthorizedResponse({
    description: 'NOT_LOGGED_IN: there is no session, or it has ended',
    standardSchema: apiErrorSchema,
  })
  @ApiNotFoundResponse({
    description: 'PROFILE_NOT_FOUND: nobody has this ID',
    standardSchema: apiErrorSchema,
  })
  async view(@Param({ schema: profileAddressSchema }) { id }: ProfileAddress): Promise<Profile> {
    return this.profiles.view(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit your own profile' })
  @ApiOkResponse({ description: 'The profile after the change', standardSchema: profileSchema })
  @ApiBadRequestResponse({
    description: 'VALIDATION_FAILED: the ID or the new name is not valid',
    standardSchema: apiErrorSchema,
  })
  @ApiUnauthorizedResponse({
    description: 'NOT_LOGGED_IN: there is no session, or it has ended',
    standardSchema: apiErrorSchema,
  })
  @ApiForbiddenResponse({
    description: 'NOT_YOUR_PROFILE: the ID belongs to someone else, or to nobody',
    standardSchema: apiErrorSchema,
  })
  async edit(
    @CurrentAccount() account: Account,
    @Param({ schema: profileAddressSchema }) { id }: ProfileAddress,
    @Body({ schema: editProfileSchema }) body: EditProfile,
  ): Promise<Profile> {
    return this.profiles.edit(account, id, body);
  }
}
