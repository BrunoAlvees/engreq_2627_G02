import { Router } from 'express';

export const healthRouter = Router();

// GET /api/health: shows the API is running and which commit is deployed.
healthRouter.get('/', (_req, res) => {
  res.status(200).json({ status: 'ok', version: process.env.APP_VERSION ?? 'dev' });
});
