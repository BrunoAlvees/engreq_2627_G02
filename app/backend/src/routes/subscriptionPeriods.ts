import { Router } from 'express';
import { deliveryDateToJson, periodToJson, type SubscriptionPeriodService } from '../domain/subscriptionPeriod.js';

// REST resources of US2. AMAPs are created here only to own periods: authentication and roles are T6 (João).
export function subscriptionPeriodRouter(service: SubscriptionPeriodService): Router {
  const router = Router();

  router.post('/amaps', async (req, res) => {
    const amap = await service.createAmap(req.body ?? {});
    res.status(201).location(`/api/amaps/${amap.id}`).json(amap);
  });
  router.get('/amaps', async (_req, res) => res.json(await service.listAmaps()));
  // US10: the FAIR administrator sets the region of an AMAP (body { region }, null to clear it); answers the AMAP.
  router.put('/amaps/:amapId/region', async (req, res) => res.json(await service.setAmapRegion(req.params.amapId, req.body ?? {})));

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
  // Correct or delete a draft period (code review D2).
  router.patch('/subscription-periods/:id', async (req, res) =>
    res.json(periodToJson(await service.updatePeriod(req.params.id, req.body ?? {}))),
  );
  router.delete('/subscription-periods/:id', async (req, res) => {
    await service.deletePeriod(req.params.id);
    res.status(204).end();
  });

  // Whether producers can be notified yet (false until step 5b): the screen disables opening (code review D1).
  router.get('/notifications/status', (_req, res) => res.json({ ready: service.notificationsReady() }));

  // Delivery dates of a period (AC2, AC3, AC7).
  router.post('/subscription-periods/:id/delivery-dates', async (req, res) => {
    const date = await service.addDeliveryDate(req.params.id, req.body ?? {});
    res
      .status(201)
      .location(`/api/subscription-periods/${req.params.id}/delivery-dates/${date.id}`)
      .json(deliveryDateToJson(date));
  });
  router.get('/subscription-periods/:id/delivery-dates', async (req, res) =>
    res.json((await service.listDeliveryDates(req.params.id)).map(deliveryDateToJson)),
  );
  router.delete('/subscription-periods/:id/delivery-dates/:dateId', async (req, res) => {
    await service.removeDeliveryDate(req.params.id, req.params.dateId);
    res.status(204).end();
  });

  // Open the period (AC4, AC7): DRAFT → OPEN, then the AMAP's active producers are emailed.
  // The answer says who was notified and whether each email was sent.
  router.post('/subscription-periods/:id/opening', async (req, res) => {
    const { period, notifications } = await service.openPeriod(req.params.id, req.body ?? {});
    res.json({ period: periodToJson(period), notifications });
  });

  // FR-17 (Bruno, 10/12): the subscription deadline, set or changed at any time; null removes it.
  router.put('/subscription-periods/:id/subscription-deadline', async (req, res) => {
    res.json(periodToJson(await service.setSubscriptionDeadline(req.params.id, req.body ?? {})));
  });

  return router;
}
