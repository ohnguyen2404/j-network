import { Controller, Get, Header, Param } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { apiErrorSchema } from '../errors/api-error.js';
import { type Profile, profileSchema } from '../users/profile.js';
import { type ProfileAddress, profileAddressSchema } from './profiles.schemas.js';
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
}
