import express, { type NextFunction, type Request, type Response } from 'express';
import { DomainError } from './domain/errors.js';
import { SubscriptionPeriodService } from './domain/subscriptionPeriod.js';
import { InMemorySubscriptionPeriodRepository } from './repositories/inMemorySubscriptionPeriodRepository.js';
import { ConsoleEmailSender, NoProducersYet } from './notifications/temporaryAdapters.js';
import { healthRouter } from './routes/health.js';
import { subscriptionPeriodRouter } from './routes/subscriptionPeriods.js';

// Builds the Express app without starting the server, so tests can call it directly.
// Services are injected: PostgreSQL in production, memory in the tests (same pattern as US1).
export function createApp(options: { periods?: SubscriptionPeriodService } = {}) {
  const periods =
    options.periods ??
    new SubscriptionPeriodService(new InMemorySubscriptionPeriodRepository(), new NoProducersYet(), new ConsoleEmailSender());
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api', subscriptionPeriodRouter(periods));

  // Domain errors become the matching HTTP status; malformed JSON is a 400; anything else is a 500.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
      return;
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Unexpected error' } });
  });
  return app;
}
