import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { CatalogueService } from './domain/catalogue.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';
import { PrismaPeriodOfferRepository } from './repositories/prismaPeriodOfferRepository.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const catalogueRepository = new PrismaCatalogueRepository(db);
const periodRepository = new PrismaSubscriptionPeriodRepository(db);
const catalogue = new CatalogueService(catalogueRepository);
// Producers and email are temporary until step 5b of US2 (see notifications/temporaryAdapters.ts).
const periods = new SubscriptionPeriodService(
  periodRepository,
  new NoProducersYet(),
  new ConsoleEmailSender(),
);

const port = Number(process.env.PORT ?? 3000);
// US3 reads the catalogue (US1) and the periods (US2) through their repositories.
const periodOffers = new PeriodOfferService(new PrismaPeriodOfferRepository(db), catalogueRepository, periodRepository);

createApp({ catalogue, periods, periodOffers }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
