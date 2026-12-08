import express, { type NextFunction, type Request, type Response } from 'express';
import { AccountStatementService } from './domain/accountStatement.js';
import { CatalogueService } from './domain/catalogue.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { DomainError } from './domain/types.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { InMemoryAccountStatementRepository } from './repositories/inMemoryAccountStatementRepository.js';
import { InMemoryCatalogueRepository } from './repositories/inMemoryCatalogueRepository.js';
import { InMemorySubscriptionPeriodRepository } from './repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from './repositories/inMemorySubscriptionSource.js';
import { accountStatementRouter } from './routes/accountStatements.js';
import { catalogueRouter } from './routes/catalogue.js';
import { healthRouter } from './routes/health.js';
import { subscriptionPeriodRouter } from './routes/subscriptionPeriods.js';

// Builds the Express app without starting the server, so tests can call it directly.
// Services are injected: PostgreSQL in production, memory in the tests.
export function createApp(
  options: { catalogue?: CatalogueService; periods?: SubscriptionPeriodService; accounts?: AccountStatementService } = {},
) {
  const catalogue = options.catalogue ?? new CatalogueService(new InMemoryCatalogueRepository());
  // US2 and US5 read the same periods, so by default they share one in-memory repository.
  const periodRepo = new InMemorySubscriptionPeriodRepository();
  const periods =
    options.periods ?? new SubscriptionPeriodService(periodRepo, new NoProducersYet(), new ConsoleEmailSender());
  const accounts =
    options.accounts ??
    new AccountStatementService(periodRepo, new InMemorySubscriptionSource(), new InMemoryAccountStatementRepository());
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api', catalogueRouter(catalogue));
  app.use('/api', subscriptionPeriodRouter(periods));
  app.use('/api', accountStatementRouter(accounts));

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
