import express, { type NextFunction, type Request, type Response } from 'express';
import { CatalogueService } from './domain/catalogue.js';
import { PeriodOfferService } from './domain/periodOffer.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { DomainError } from './domain/types.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { InMemoryCatalogueRepository } from './repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from './repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from './repositories/inMemorySubscriptionPeriodRepository.js';
import { catalogueRouter } from './routes/catalogue.js';
import { healthRouter } from './routes/health.js';
import { periodOfferRouter } from './routes/periodOffers.js';
import { subscriptionPeriodRouter } from './routes/subscriptionPeriods.js';

// Builds the Express app without starting the server, so tests can call it directly.
// Services are injected: PostgreSQL in production, memory in the tests.
export function createApp(
  options: { catalogue?: CatalogueService; periods?: SubscriptionPeriodService; periodOffers?: PeriodOfferService } = {},
) {
  // The in-memory repositories are shared, so that US3 (period offers) sees the catalogue of US1 and the periods of US2.
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const catalogue = options.catalogue ?? new CatalogueService(catalogueRepository);
  const periods =
    options.periods ?? new SubscriptionPeriodService(periodRepository, new NoProducersYet(), new ConsoleEmailSender());
  const periodOffers =
    options.periodOffers ?? new PeriodOfferService(new InMemoryPeriodOfferRepository(), catalogueRepository, periodRepository);
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api', catalogueRouter(catalogue));
  app.use('/api', subscriptionPeriodRouter(periods));
  app.use('/api', periodOfferRouter(periodOffers));

  // Domain errors become the matching HTTP status (403 / 404 / 409 / 422); anything else is a 500.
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
