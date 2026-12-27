import { Router } from 'express';
import type { PeriodOfferService } from '../domain/periodOffer.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// REST resources of US3: the producer's offer for a subscription period. Until authentication exists (T6, João)
// the producer is named in the address, as in US1.
// T8: `events` tells the AMAP's co-producers of a new offer (N2).
export function periodOfferRouter(service: PeriodOfferService, events?: NotificationEvents): Router {
  const router = Router();

  router.post('/producers/:producerId/period-offers', async (req, res) => {
    const { producerId } = req.params;
    const offer = await service.create(producerId, req.body ?? {});
    await events?.offerCreated(offer);
    res.status(201).location(`/api/producers/${producerId}/period-offers/${offer.id}`).json(offer);
  });

  // ?periodId=<id> keeps only the offers of one subscription period.
  router.get('/producers/:producerId/period-offers', async (req, res) => {
    const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
    res.json(await service.list(req.params.producerId, periodId));
  });

  router.get('/producers/:producerId/period-offers/:id', async (req, res) =>
    res.json(await service.get(req.params.producerId, req.params.id)),
  );

  router.put('/producers/:producerId/period-offers/:id', async (req, res) =>
    res.json(await service.update(req.params.producerId, req.params.id, req.body ?? {})),
  );

  return router;
}
