import { Router } from 'express';
import { periodToJson, type SubscriptionPeriodService } from '../domain/subscriptionPeriod.js';

// REST resources of US2. AMAPs are created here only to own periods: authentication and roles are T6 (João).
export function subscriptionPeriodRouter(service: SubscriptionPeriodService): Router {
  const router = Router();

  router.post('/amaps', async (req, res) => {
    const amap = await service.createAmap(req.body ?? {});
    res.status(201).location(`/api/amaps/${amap.id}`).json(amap);
  });
  router.get('/amaps', async (_req, res) => res.json(await service.listAmaps()));

  router.post('/amaps/:amapId/subscription-periods', async (req, res) => {
    const period = await service.createPeriod(req.params.amapId, req.body ?? {});
    res.status(201).location(`/api/subscription-periods/${period.id}`).json(periodToJson(period));
  });
  router.get('/amaps/:amapId/subscription-periods', async (req, res) =>
    res.json((await service.listPeriods(req.params.amapId)).map(periodToJson)),
  );

  router.get('/subscription-periods/:id', async (req, res) =>
    res.json(periodToJson(await service.getPeriod(req.params.id))),
  );

  return router;
}
