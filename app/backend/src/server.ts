import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { CatalogueService } from './domain/catalogue.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const catalogue = new CatalogueService(new PrismaCatalogueRepository(db));
// Producers and email are temporary until step 5b of US2 (see notifications/temporaryAdapters.ts).
const periods = new SubscriptionPeriodService(
  new PrismaSubscriptionPeriodRepository(db),
  new NoProducersYet(),
  new ConsoleEmailSender(),
);

const port = Number(process.env.PORT ?? 3000);
createApp({ catalogue, periods }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
