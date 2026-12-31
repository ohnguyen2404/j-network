import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);

// BEST PRACTICE: listen on 127.0.0.1, so only this computer can reach the development server.
// Without an address, Node.js listens on every network, including public Wi-Fi.
await app.listen(3000, '127.0.0.1');
