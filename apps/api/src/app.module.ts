import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthModule } from './auth/auth.module.js';
import { envSchema } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { ErrorsModule } from './errors/errors.module.js';
import { HealthModule } from './health/health.module.js';
import { MailModule } from './mail/mail.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';

/**
 * The root module: the list of features the server is made of.
 *
 * BEST PRACTICE: one module for each feature (health, accounts and profiles now, later posts and
 * chat). A feature keeps its files together and shares only what it exports, like a folder of
 * components with an index file in a front-end project.
 */
@Module({
  imports: [
    // BEST PRACTICE: settings come from the environment, not from the code. The same build then
    // runs on a laptop, in tests and in production, and only the settings differ.
    // A real environment variable wins over the same name in the .env file.
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
      // Tests set everything themselves, so your own .env file can't change their result.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    DatabaseModule,
    ErrorsModule,
    HealthModule,
    MailModule,
    AuthModule,
    ProfilesModule,
  ],
})
export class AppModule {}
