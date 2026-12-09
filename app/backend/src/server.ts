import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { AccessService } from './domain/access.js';
import { CatalogueService } from './domain/catalogue.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { SupplyService } from './domain/supply.js';
import { SupplyProducerDirectory } from './notifications/supplyProducerDirectory.js';
import { ConsoleEmailSender } from './notifications/temporaryAdapters.js';
import { PrismaAccessRepository } from './repositories/prismaAccessRepository.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';
import { PrismaPeriodOfferRepository } from './repositories/prismaPeriodOfferRepository.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';
import { PrismaSupplyRepository } from './repositories/prismaSupplyRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const catalogueRepository = new PrismaCatalogueRepository(db);
const periodRepository = new PrismaSubscriptionPeriodRepository(db);
const supplyRepository = new PrismaSupplyRepository(db);
const catalogue = new CatalogueService(catalogueRepository);
// US2 step 5b: the producers to notify are the AMAP's active suppliers (P6). The email is still printed until the
// real sender is merged (see notifications/temporaryAdapters.ts).
const periods = new SubscriptionPeriodService(
  periodRepository,
  new SupplyProducerDirectory(supplyRepository, catalogueRepository),
  new ConsoleEmailSender(),
);
const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);

const port = Number(process.env.PORT ?? 3000);
// US3 reads the catalogue (US1) and the periods (US2) through their repositories.
const periodOffers = new PeriodOfferService(
  new PrismaPeriodOfferRepository(db),
  catalogueRepository,
  periodRepository,
  supplyRepository,
);

// Task T6: people, roles and sessions in PostgreSQL. Accounts are created with src/scripts/createAccounts.ts.
const access = new AccessService(new PrismaAccessRepository(db), catalogueRepository, periodRepository);

createApp({ catalogue, periods, periodOffers, supplies, access }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
