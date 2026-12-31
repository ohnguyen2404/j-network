import { Controller, Get } from '@nestjs/common';

export interface HealthStatus {
  status: 'ok';
}

/** Lets Docker, a load balancer or a person ask: "is the server working?" */
@Controller('health')
export class HealthController {
  /**
   * BEST PRACTICE: "live" only says that the process answers. It doesn't check the database,
   * because a tool that restarts the server when this fails can't repair a database that way.
   */
  @Get('live')
  live(): HealthStatus {
    return { status: 'ok' };
  }
}
