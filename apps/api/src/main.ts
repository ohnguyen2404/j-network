import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import type { Env } from './config/env.schema.js';
import { configureApp } from './configure-app.js';
import { AppLogger } from './logging/app-logger.js';

// bufferLogs holds the first log lines back for a moment, until our own logger is ready.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });

// BEST PRACTICE: read settings through ConfigService, never from process.env in feature code.
// These values were checked at startup and have the right type: PORT is a number here.
const config = app.get<ConfigService<Env, true>>(ConfigService);

// BEST PRACTICE: write logs to the standard output and nothing else. Docker, or whatever runs the
// server, collects them from there, so the server never has to manage log files.
app.useLogger(new AppLogger(config.get('NODE_ENV', { infer: true })));
configureApp(app);

// BEST PRACTICE: say which address to listen on. Without one, Node.js listens on every network,
// so in development anyone on the same Wi-Fi could open the server.
await app.listen(config.get('PORT', { infer: true }), config.get('HOST', { infer: true }));
