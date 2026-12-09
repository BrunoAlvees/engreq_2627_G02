import express, { type NextFunction, type Request, type Response } from 'express';
import { accessPolicy } from './access/policy.js';
import { AccessService, type Authenticator } from './domain/access.js';
import { AccountStatementService } from './domain/accountStatement.js';
import { ManagementKpiService } from './domain/managementKpis.js';
import { CatalogueService } from './domain/catalogue.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { PhotoService } from './domain/photo.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { SupplyService } from './domain/supply.js';
import { DomainError } from './domain/types.js';
import { SupplyProducerDirectory } from './notifications/supplyProducerDirectory.js';
import { ConsoleEmailSender } from './notifications/consoleEmailSender.js';
import { InMemoryAccessRepository } from './repositories/inMemoryAccessRepository.js';
import { InMemoryAccountStatementRepository } from './repositories/inMemoryAccountStatementRepository.js';
import { InMemoryCatalogueRepository } from './repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from './repositories/inMemoryPeriodOfferRepository.js';
import { InMemoryPhotoRepository } from './repositories/inMemoryPhotoRepository.js';
import { InMemorySubscriptionPeriodRepository } from './repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from './repositories/inMemorySubscriptionSource.js';
import { InMemorySupplyRepository } from './repositories/inMemorySupplyRepository.js';
import { accountStatementRouter } from './routes/accountStatements.js';
import { managementKpiRouter } from './routes/managementKpis.js';
import { catalogueRouter } from './routes/catalogue.js';
import { healthRouter } from './routes/health.js';
import { periodOfferRouter } from './routes/periodOffers.js';
import { photoRouter } from './routes/photos.js';
import { sessionRouter } from './routes/sessions.js';
import { subscriptionPeriodRouter } from './routes/subscriptionPeriods.js';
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
    // Task T6: sign-in and accounts. `authenticator` says who owns a session; it defaults to `access`. The tests of
    // the user stories pass one that lets everything through (tests/openAccess.ts); production uses AccessService.
    access?: AccessService;
    authenticator?: Authenticator;
  } = {},
) {
  // The in-memory repositories are shared, so that US3 (period offers) sees the catalogue of US1, the periods of US2
  // and the producer-AMAP links (P6), and US5 (account statements) the periods of US2.
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const periodOfferRepository = new InMemoryPeriodOfferRepository();
  const accessRepository = new InMemoryAccessRepository();
  const catalogue = options.catalogue ?? new CatalogueService(catalogueRepository, periodOfferRepository);
  const periods =
    options.periods ??
    new SubscriptionPeriodService(
      periodRepository,
      new SupplyProducerDirectory(supplyRepository, catalogueRepository, accessRepository),
      new ConsoleEmailSender(),
    );
  const periodOffers =
    options.periodOffers ??
    new PeriodOfferService(periodOfferRepository, catalogueRepository, periodRepository, supplyRepository);
  const supplies = options.supplies ?? new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const access = options.access ?? new AccessService(accessRepository, catalogueRepository, periodRepository);
  const photos = options.photos ?? new PhotoService(new InMemoryPhotoRepository());
  // US5 and US7 read the same subscriptions (US4 not in main yet).
  const subscriptions = new InMemorySubscriptionSource();
  const accounts =
    options.accounts ?? new AccountStatementService(periodRepository, subscriptions, new InMemoryAccountStatementRepository());
  const kpis = options.kpis ?? new ManagementKpiService(periodRepository, subscriptions);
  const app = express();
  app.use(express.json());
  // Every /api call goes through the access rules first (src/access/policy.ts).
  app.use('/api', accessPolicy({ authenticator: options.authenticator ?? access, periods, supplies }));
  app.use('/api', sessionRouter(access));
  app.use('/api/health', healthRouter);
  app.use('/api', catalogueRouter(catalogue));
  app.use('/api', photoRouter(photos));
  app.use('/api', subscriptionPeriodRouter(periods));
  app.use('/api', periodOfferRouter(periodOffers));
  app.use('/api', supplyRouter(supplies));
  app.use('/api', accountStatementRouter(accounts));
  app.use('/api', managementKpiRouter(kpis));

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
