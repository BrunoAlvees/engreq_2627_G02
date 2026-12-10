import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { AccessService } from './domain/access.js';
import { AccountStatementService } from './domain/accountStatement.js';
import { ManagementKpiService } from './domain/managementKpis.js';
import { RecordedSubscriptionSource, SubscriptionService } from './domain/subscription.js';
import { CatalogueService } from './domain/catalogue.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { PhotoService } from './domain/photo.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { SupplyService } from './domain/supply.js';
import { SupplyProducerDirectory } from './notifications/supplyProducerDirectory.js';
import { emailSenderFromEnv } from './notifications/smtpEmailSender.js';
import { InMemoryAccountStatementRepository } from './repositories/inMemoryAccountStatementRepository.js';
import { PrismaSubscriptionRepository } from './repositories/prismaSubscriptionRepository.js';
import { PrismaAccessRepository } from './repositories/prismaAccessRepository.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';
import { PrismaPeriodOfferRepository } from './repositories/prismaPeriodOfferRepository.js';
import { PrismaPhotoRepository } from './repositories/prismaPhotoRepository.js';
import { PrismaSubscriptionPeriodRepository } from './repositories/prismaSubscriptionPeriodRepository.js';
import { PrismaSupplyRepository } from './repositories/prismaSupplyRepository.js';

// Production wiring: data is stored in PostgreSQL (DATABASE_URL in .env).
const db = new PrismaClient();
const catalogueRepository = new PrismaCatalogueRepository(db);
const periodRepository = new PrismaSubscriptionPeriodRepository(db);
const supplyRepository = new PrismaSupplyRepository(db);
const periodOfferRepository = new PrismaPeriodOfferRepository(db);
// The period offers (US3) say which catalogue offers are in use and cannot be deleted.
const catalogue = new CatalogueService(catalogueRepository, periodOfferRepository);
// US2 step 5b: the producers to notify are the AMAP's active suppliers (P6), by SMTP (Resend) when SMTP_HOST is set.
const accessRepository = new PrismaAccessRepository(db);
const email = emailSenderFromEnv();
console.log(`Emails: ${email.description}`);
const periods = new SubscriptionPeriodService(
  periodRepository,
  new SupplyProducerDirectory(supplyRepository, catalogueRepository, accessRepository),
  email.sender,
);
const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);

const port = Number(process.env.PORT ?? 3000);
// US3 reads the catalogue (US1) and the periods (US2) through their repositories.
const subscriptionRepository = new PrismaSubscriptionRepository(db);
const periodOffers = new PeriodOfferService(
  periodOfferRepository,
  catalogueRepository,
  periodRepository,
  supplyRepository,
  (id) => subscriptionRepository.hasSubscriptions(id), // US4: an offer with subscriptions can no longer change
);

// Task T6: people, roles and sessions in PostgreSQL. Accounts are created with src/scripts/createAccounts.ts.
const access = new AccessService(accessRepository, catalogueRepository, periodRepository);

// US1: photos of products and baskets, in PostgreSQL.
const photos = new PhotoService(new PrismaPhotoRepository(db));

// US4: subscriptions in PostgreSQL. US5 (amounts) and US7 (KPIs) read them through their port; the statements
// themselves stay in memory for now (US5 A6).
const subscriptionService = new SubscriptionService(
  subscriptionRepository,
  periodOfferRepository,
  periodRepository,
  catalogueRepository,
  supplyRepository,
  accessRepository,
);
const subscriptions = new RecordedSubscriptionSource(subscriptionRepository, subscriptionService, catalogueRepository);
const accounts = new AccountStatementService(periodRepository, subscriptions, new InMemoryAccountStatementRepository());

// US7: the management KPIs, calculated from the same subscriptions as US5 (US4).
const kpis = new ManagementKpiService(periodRepository, subscriptions);

createApp({ catalogue, periods, periodOffers, supplies, access, photos, accounts, kpis, subscriptions: subscriptionService }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
