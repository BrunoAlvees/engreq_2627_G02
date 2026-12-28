import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { AccessService } from './domain/access.js';
import { AccountStatementService } from './domain/accountStatement.js';
import { ManagementKpiService } from './domain/managementKpis.js';
import { RecordedSubscriptionSource, SubscriptionService, todayInPortugal } from './domain/subscription.js';
import { PaymentService, paidOrPendingIn } from './domain/subscriptionPayment.js';
import { paymentGatewayFromEnv } from './payments/stripeGateway.js';
import { PrismaPaymentRepository } from './repositories/prismaPaymentRepository.js';
import { BasketCompositionService } from './domain/basketComposition.js';
import { ExclusionService } from './domain/exclusion.js';
import { PrismaAccountStatementRepository } from './repositories/prismaAccountStatementRepository.js';
import { PrismaAMAPPaymentRepository } from './repositories/prismaAMAPPaymentRepository.js';
import { CatalogueService } from './domain/catalogue.js';
import { CoProducerStayService, ProductKpiService } from './domain/managementKpisSprint2.js';
import { DeliveryService } from './domain/delivery.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { PhotoService } from './domain/photo.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { PublicOfferService } from './domain/publicOffer.js';
import { SupplyService } from './domain/supply.js';
import { SupplyProducerDirectory } from './notifications/supplyProducerDirectory.js';
import { emailSenderFromEnv } from './notifications/smtpEmailSender.js';
import { Notifier } from './domain/notifier.js';
import { NotificationEvents } from './notifications/notificationEvents.js';
import { PrismaNotificationRepository } from './repositories/prismaNotificationRepository.js';
import { PrismaSubscriptionRepository } from './repositories/prismaSubscriptionRepository.js';
import { PrismaBasketCompositionRepository } from './repositories/prismaBasketCompositionRepository.js';
import { PrismaExclusionRepository } from './repositories/prismaExclusionRepository.js';
import { PrismaAccessRepository } from './repositories/prismaAccessRepository.js';
import { PrismaJoiningRequestRepository } from './repositories/prismaJoiningRequestRepository.js';
import { JoiningService } from './domain/joiningRequest.js';
import { FarmApplicationService } from './domain/farmApplication.js';
import { PrismaFarmApplicationRepository } from './repositories/prismaFarmApplicationRepository.js';
import { PeopleService } from './domain/people.js';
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
// US8: a product in the composition of some delivery date cannot be deleted either.
const compositionRepository = new PrismaBasketCompositionRepository(db);
const catalogue = new CatalogueService(catalogueRepository, periodOfferRepository, (id) => compositionRepository.usesProduct(id));
// US2 step 5b: the producers to notify are the AMAP's active suppliers (P6), by SMTP (Resend) when SMTP_HOST is set.
const accessRepository = new PrismaAccessRepository(db);
const email = emailSenderFromEnv();
console.log(`Emails: ${email.description}`);
// T8: every email goes through the Notifier, which stores it in PostgreSQL with its result (AC2).
const notifier = new Notifier(email.sender, new PrismaNotificationRepository(db), process.env.APP_URL?.trim() || undefined);
const periods = new SubscriptionPeriodService(
  periodRepository,
  new SupplyProducerDirectory(supplyRepository, catalogueRepository, accessRepository),
  notifier,
);
const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository,
  async (producerId) => (await accessRepository.listFarmMembers(producerId)).length);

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

// Task T6: people, roles and sessions in PostgreSQL. T7: people also create their own account and ask for a password
// link, sent by the same email sender as the period openings (APP_URL is where the link points to).
const appUrl = process.env.APP_URL?.trim() || undefined;
if (!appUrl) console.warn('APP_URL is not set: password links point to http://localhost:5173');
const access = new AccessService(accessRepository, catalogueRepository, periodRepository, { email: notifier, appUrl });
// T7: joining requests in PostgreSQL.
const joining = new JoiningService(new PrismaJoiningRequestRepository(db), access, periodRepository);
// T7: AMAP managers, a farm's people and roles.
const people = new PeopleService(accessRepository, access, catalogueRepository, periodRepository);

// US1: photos of products and baskets, in PostgreSQL.
const photos = new PhotoService(new PrismaPhotoRepository(db));

// US4 phase 2: the payments of the subscriptions, in PostgreSQL.
const paymentRepository = new PrismaPaymentRepository(db);

// US4: subscriptions in PostgreSQL. US5 (amounts) and US7 (KPIs) read them through their port; since Sprint 2 the
// US5 statements and the payments through the AMAP (account aggregation) are in PostgreSQL too (backlog B-07).
const subscriptionService = new SubscriptionService(
  subscriptionRepository,
  periodOfferRepository,
  periodRepository,
  catalogueRepository,
  supplyRepository,
  accessRepository,
  todayInPortugal,
  paidOrPendingIn(paymentRepository),
);
// US4 phase 2: card payments through Stripe Checkout in test mode (STRIPE_SECRET_KEY); off without a key.
// APP_URL is where the browser comes back to from Stripe (e.g. https://fairamap.b-host.me).
const stripe = paymentGatewayFromEnv(process.env);
console.log(`Card payments: ${stripe.description}`);
const payments = new PaymentService(subscriptionService, periodOfferRepository, paymentRepository, stripe.gateway, catalogueRepository, periodRepository);
const subscriptions = new RecordedSubscriptionSource(subscriptionRepository, subscriptionService, catalogueRepository, paymentRepository);
const accounts = new AccountStatementService(periodRepository, subscriptions, new PrismaAccountStatementRepository(db), new PrismaAMAPPaymentRepository(db));

// US7: the management KPIs, calculated from the same subscriptions as US5 (US4).
const kpis = new ManagementKpiService(periodRepository, subscriptions);


// US8: the composition of each basket on each delivery date, in PostgreSQL; the subscribers are told by email.
const compositions = new BasketCompositionService(
  compositionRepository, periodOfferRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository,
  notifier, todayInPortugal,
);
// US9: the products each co-producer prefers not to receive in a basket, in PostgreSQL.
const exclusions = new ExclusionService(new PrismaExclusionRepository(db), catalogueRepository, compositions, periodRepository, subscriptionRepository);
// US6: the producer records the delivered quantities in the subscriptions (PostgreSQL), which K1 (US7) reads; the
// baskets of that date keep the composition they were delivered with (US8).
const deliveries = new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, (p, period, date) =>
  compositions.keepDelivered(p, period, date),
  todayInPortugal,
);

// US7 Sprint 2: K6 (per product, from the US8 compositions) and K7 (time co-producers stay, from the T7 dates).
const productKpis = new ProductKpiService(periodRepository, subscriptionRepository, catalogueRepository, compositions);
const coProducerStay = new CoProducerStayService(periodRepository, accessRepository, todayInPortugal);

// FR-08: applications of new farms, in PostgreSQL.
const farmApplications = new FarmApplicationService(new PrismaFarmApplicationRepository(db), catalogue, access, supplies);
// US10: what a visitor sees of the active AMAPs (public, read only).
const publicOffers = new PublicOfferService(periodRepository, supplies, subscriptionService, todayInPortugal);

// T8: the emails of the events N2 to N9, to the people each one concerns.
const notificationEvents = new NotificationEvents(notifier, accessRepository, catalogueRepository, periodRepository);

createApp({ notifier, notificationEvents, catalogue, periods, periodOffers, supplies, access, joining, farmApplications, people, photos, accounts, kpis, productKpis, coProducerStay, deliveries, compositions, exclusions, subscriptions: subscriptionService, payments, publicOffers, appUrl }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
