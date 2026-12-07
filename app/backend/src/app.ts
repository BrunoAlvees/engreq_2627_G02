import express, { type NextFunction, type Request, type Response } from 'express';
import { CatalogueService } from './domain/catalogue.js';
import { DomainError } from './domain/types.js';
import { InMemoryCatalogueRepository } from './repositories/inMemoryCatalogueRepository.js';
import { catalogueRouter } from './routes/catalogue.js';
import { healthRouter } from './routes/health.js';

// Builds the Express app without starting the server, so tests can call it directly.
// The catalogue service is injected: PostgreSQL in production, memory in the tests.
export function createApp(options: { catalogue?: CatalogueService } = {}) {
  const catalogue = options.catalogue ?? new CatalogueService(new InMemoryCatalogueRepository());
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api', catalogueRouter(catalogue));

  // Domain errors become the matching HTTP status (404 / 422); anything else is a 500.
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
