import { Module } from '@nestjs/common';

import { HealthModule } from './health/health.module.js';

/**
 * The root module: the list of features the server is made of.
 *
 * BEST PRACTICE: one module for each feature (health now, later users, posts and chat). A feature
 * keeps its files together and shares only what it exports, like a folder of components with an
 * index file in a front-end project.
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
