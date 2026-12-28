import express, { type NextFunction, type Request, type Response } from 'express';
import { accessPolicy } from './access/policy.js';
import { AccessService, type Authenticator } from './domain/access.js';
import { AccountStatementService } from './domain/accountStatement.js';
import { CoProducerStayService, ProductKpiService } from './domain/managementKpisSprint2.js';
import { ManagementKpiService } from './domain/managementKpis.js';
import { RecordedSubscriptionSource, SubscriptionService, todayInPortugal } from './domain/subscription.js';
import { PaymentService, paidOrPendingIn } from './domain/subscriptionPayment.js';
import { paymentsOff } from './payments/stripeGateway.js';
import { InMemoryPaymentRepository } from './repositories/inMemoryPaymentRepository.js';
import { BasketCompositionService } from './domain/basketComposition.js';
import { ExclusionService } from './domain/exclusion.js';
import { CatalogueService } from './domain/catalogue.js';
import { DeliveryService } from './domain/delivery.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { PhotoService } from './domain/photo.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { SupplyService } from './domain/supply.js';
import { DomainError } from './domain/types.js';
import { SupplyProducerDirectory } from './notifications/supplyProducerDirectory.js';
import { ConsoleEmailSender } from './notifications/consoleEmailSender.js';
import { Notifier } from './domain/notifier.js';
import { NotificationEvents } from './notifications/notificationEvents.js';
import { notificationRouter } from './routes/notifications.js';
import { InMemoryNotificationRepository } from './repositories/inMemoryNotificationRepository.js';
import { InMemoryBasketCompositionRepository } from './repositories/inMemoryBasketCompositionRepository.js';
import { InMemoryExclusionRepository } from './repositories/inMemoryExclusionRepository.js';
import { InMemoryAccessRepository } from './repositories/inMemoryAccessRepository.js';
import { InMemoryJoiningRequestRepository } from './repositories/inMemoryJoiningRequestRepository.js';
import { JoiningService } from './domain/joiningRequest.js';
import { FarmApplicationService } from './domain/farmApplication.js';
import { InMemoryFarmApplicationRepository } from './repositories/inMemoryFarmApplicationRepository.js';
import { farmApplicationRouter } from './routes/farmApplications.js';
import { joiningRouter } from './routes/joining.js';
import { PeopleService } from './domain/people.js';
import { peopleRouter } from './routes/people.js';
import { PublicOfferService } from './domain/publicOffer.js';
import { publicOfferRouter } from './routes/publicOffers.js';
import { InMemoryAccountStatementRepository } from './repositories/inMemoryAccountStatementRepository.js';
import { InMemoryAMAPPaymentRepository } from './repositories/inMemoryAMAPPaymentRepository.js';
import { InMemoryCatalogueRepository } from './repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from './repositories/inMemoryPeriodOfferRepository.js';
import { InMemoryPhotoRepository } from './repositories/inMemoryPhotoRepository.js';
import { InMemorySubscriptionPeriodRepository } from './repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from './repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from './repositories/inMemorySupplyRepository.js';
import { accountStatementRouter } from './routes/accountStatements.js';
import { managementKpiRouter } from './routes/managementKpis.js';
import { basketCompositionRouter } from './routes/basketCompositions.js';
import { exclusionRouter } from './routes/exclusions.js';
import { catalogueRouter } from './routes/catalogue.js';
import { deliveryRouter } from './routes/deliveries.js';
import { healthRouter } from './routes/health.js';
import { periodOfferRouter } from './routes/periodOffers.js';
import { photoRouter } from './routes/photos.js';
import { sessionRouter } from './routes/sessions.js';
import { subscriptionPeriodRouter } from './routes/subscriptionPeriods.js';
import { subscriptionRouter } from './routes/subscriptions.js';
import { supplyRouter } from './routes/supplies.js';

// Builds the Express app without starting the server, so tests can call it directly.
// Services are injected: PostgreSQL in production, memory in the tests.
export function createApp(
  options: {
    catalogue?: CatalogueService;
    periods?: SubscriptionPeriodService;
    periodOffers?: PeriodOfferService;
    supplies?: SupplyService;
    photos?: PhotoService;
    accounts?: AccountStatementService;
    kpis?: ManagementKpiService;
    productKpis?: ProductKpiService; // US7 Sprint 2: K6
    coProducerStay?: CoProducerStayService; // US7 Sprint 2: K7
    deliveries?: DeliveryService; // US6
    compositions?: BasketCompositionService; // US8
    exclusions?: ExclusionService; // US9
    subscriptions?: SubscriptionService;
    // US4 phase 2: card payments (Stripe test mode) and the address the browser comes back to from Stripe.
    payments?: PaymentService;
    appUrl?: string;
    // Task T6: sign-in and accounts. `authenticator` says who owns a session; it defaults to `access`. The tests of
    // the user stories pass one that lets everything through (tests/openAccess.ts); production uses AccessService.
    access?: AccessService;
    authenticator?: Authenticator;
    joining?: JoiningService; // T7: joining requests
    farmApplications?: FarmApplicationService; // FR-08: farms not on the platform yet
    people?: PeopleService; // T7: AMAP managers, a farm's people and roles
    publicOffers?: PublicOfferService; // US10: what a visitor sees
    // T8: the sender that stores every notification, and the emails of the events N2 to N9 (built on the same
    // repositories as the services given above, by the tests that check them).
    notifier?: Notifier;
    notificationEvents?: NotificationEvents;
  } = {},
) {
  // The in-memory repositories are shared, so that US3 (period offers) sees the catalogue of US1, the periods of US2
  // and the producer-AMAP links (P6), and US5 (account statements) the periods of US2.
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const periodOfferRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const paymentRepository = new InMemoryPaymentRepository();
  const accessRepository = new InMemoryAccessRepository();
  const compositionRepository = new InMemoryBasketCompositionRepository();
  // T8: every email goes through the Notifier, which stores it (AC2).
  const notifier = options.notifier ?? new Notifier(new ConsoleEmailSender(), new InMemoryNotificationRepository(), options.appUrl);
  const catalogue =
    options.catalogue ?? new CatalogueService(catalogueRepository, periodOfferRepository, (id) => compositionRepository.usesProduct(id));
  const periods =
    options.periods ??
    new SubscriptionPeriodService(
      periodRepository,
      new SupplyProducerDirectory(supplyRepository, catalogueRepository, accessRepository),
      notifier,
    );
  const periodOffers =
    options.periodOffers ??
    new PeriodOfferService(periodOfferRepository, catalogueRepository, periodRepository, supplyRepository, (id) =>
      subscriptionRepository.hasSubscriptions(id),
    );
  const supplies = options.supplies ?? new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const access =
    options.access ?? new AccessService(accessRepository, catalogueRepository, periodRepository, { email: notifier, appUrl: options.appUrl });
  const joining = options.joining ?? new JoiningService(new InMemoryJoiningRequestRepository(), access, periodRepository);
  const people = options.people ?? new PeopleService(accessRepository, access, catalogueRepository, periodRepository);
  const photos = options.photos ?? new PhotoService(new InMemoryPhotoRepository());
  // US4: co-producers subscribe; US5 and US7 read those subscriptions through their port.
  const subscriptionService =
    options.subscriptions ??
    new SubscriptionService(
      subscriptionRepository, periodOfferRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository,
      todayInPortugal, paidOrPendingIn(paymentRepository),
    );
  const payments =
    options.payments ?? new PaymentService(subscriptionService, periodOfferRepository, paymentRepository, paymentsOff, catalogueRepository, periodRepository);
  const subscriptions = new RecordedSubscriptionSource(subscriptionRepository, subscriptionService, catalogueRepository, paymentRepository);
  const accounts =
    options.accounts ?? new AccountStatementService(periodRepository, subscriptions, new InMemoryAccountStatementRepository(), new InMemoryAMAPPaymentRepository());
  const kpis = options.kpis ?? new ManagementKpiService(periodRepository, subscriptions);
  // US8: the composition of each basket on each delivery date; its subscribers (US4) are told by email.
  const compositions =
    options.compositions ??
    new BasketCompositionService(
      compositionRepository, periodOfferRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository,
      notifier, todayInPortugal,
    );
  // US7 Sprint 2: K6 reads the delivered products of US8; K7 the joining and leaving dates of T7.
  const productKpis =
    options.productKpis ?? new ProductKpiService(periodRepository, subscriptionRepository, catalogueRepository, compositions);
  const coProducerStay = options.coProducerStay ?? new CoProducerStayService(periodRepository, accessRepository, todayInPortugal);
  // US9: the products each co-producer prefers not to receive in a basket, seen by the farm with the compositions (US8).
  const exclusions =
    options.exclusions ??
    new ExclusionService(new InMemoryExclusionRepository(), catalogueRepository, compositions, periodRepository, subscriptionRepository);
  // US6: the producer records the delivered quantities in the same subscriptions (US4), which US7 (K1) reads; the
  // baskets of that date keep the composition they were delivered with (US8).
  const deliveries =
    options.deliveries ??
    new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, (p, period, date) => compositions.keepDelivered(p, period, date));
  // US10: the visitor's view reads the periods (US2), the farms that supply each AMAP (P6) and the offers (US3, US4).
  const publicOffers = options.publicOffers ?? new PublicOfferService(periodRepository, supplies, subscriptionService, todayInPortugal);
  const notificationEvents =
    options.notificationEvents ?? new NotificationEvents(notifier, accessRepository, catalogueRepository, periodRepository);
  const app = express();
  app.use(express.json());
  // Every /api call goes through the access rules first (src/access/policy.ts).
  app.use('/api', accessPolicy({ authenticator: options.authenticator ?? access, periods, supplies }));
  app.use('/api', sessionRouter(access));
  app.use('/api', joiningRouter(access, joining, notificationEvents));
  app.use('/api', notificationRouter(notifier, access));
  app.use('/api', peopleRouter(people));
  app.use('/api/health', healthRouter);
  app.use('/api', publicOfferRouter(publicOffers));
  app.use('/api', catalogueRouter(catalogue));
  app.use('/api', photoRouter(photos));
  app.use('/api', subscriptionPeriodRouter(periods));
  app.use('/api', periodOfferRouter(periodOffers, notificationEvents));
  app.use('/api', supplyRouter(supplies, notificationEvents));
  const farmApplications =
    options.farmApplications ?? new FarmApplicationService(new InMemoryFarmApplicationRepository(), catalogue, access, supplies);
  app.use('/api', farmApplicationRouter(farmApplications, notificationEvents, access, { findAmap: async (id) => (await periods.listAmaps()).find((a) => a.id === id) }));
  app.use('/api', accountStatementRouter(accounts, notificationEvents));
  app.use('/api', managementKpiRouter(kpis, productKpis, coProducerStay));
  app.use('/api', deliveryRouter(deliveries, notificationEvents));
  app.use('/api', basketCompositionRouter(compositions, subscriptionService));
  app.use('/api', exclusionRouter(exclusions, subscriptionService));
  app.use('/api', subscriptionRouter(subscriptionService, payments, options.appUrl, notificationEvents));

  // Domain errors become the matching HTTP status (401 / 403 / 404 / 409 / 422); anything else is a 500.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }
    // only a body that express.json() could not parse; any other SyntaxError is a server bug (500)
    if (err instanceof SyntaxError && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
      return;
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Unexpected error' } });
  });
  return app;
}
