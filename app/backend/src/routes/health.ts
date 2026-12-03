import { Router } from 'express';

export const healthRouter = Router();

// GET /api/health: shows the API is running.
healthRouter.get('/', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});
