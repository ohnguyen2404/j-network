import { Reflector } from '@nestjs/core';

/**
 * Marks an endpoint, or a whole controller, that works without logging in:
 *
 *   @Public()
 *   @Post('login')
 *
 * The decorator changes nothing by itself. It leaves a note that SessionGuard reads.
 */
export const Public = Reflector.createDecorator<void, true>({ transform: () => true });
