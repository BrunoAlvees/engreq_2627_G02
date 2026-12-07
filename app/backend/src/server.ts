import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const periods = new SubscriptionPeriodService(new PrismaSubscriptionPeriodRepository(db));

const port = Number(process.env.PORT ?? 3000);
createApp({ periods }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
