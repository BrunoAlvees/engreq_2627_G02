import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { AccountStatementService } from './domain/accountStatement.js';
import { CatalogueService } from './domain/catalogue.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { InMemoryAccountStatementRepository } from './repositories/inMemoryAccountStatementRepository.js';
import { InMemorySubscriptionSource } from './repositories/inMemorySubscriptionSource.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const catalogue = new CatalogueService(new PrismaCatalogueRepository(db));
// Producers and email are temporary until step 5b of US2 (see notifications/temporaryAdapters.ts).
const periodRepo = new PrismaSubscriptionPeriodRepository(db);
const periods = new SubscriptionPeriodService(
  periodRepo,
  new NoProducersYet(),
  new ConsoleEmailSender(),
);
// US5: periods come from PostgreSQL; subscriptions and statements stay in memory until US4 is in main
// (story file us5-amounts-and-balances.md, A1 and A6), so there are no subscriptions to calculate yet.
const accounts = new AccountStatementService(periodRepo, new InMemorySubscriptionSource(), new InMemoryAccountStatementRepository());

const port = Number(process.env.PORT ?? 3000);
createApp({ catalogue, periods, accounts }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
