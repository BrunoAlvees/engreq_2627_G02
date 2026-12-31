import { Router } from 'express';
import type { ExclusionService } from '../domain/exclusion.js';
import type { SubscriptionService } from '../domain/subscription.js';

// REST resources of US9 – products a co-producer prefers not to receive in a basket (Exclusion), and their substitutes.
// Who may call them (src/access/policy.ts, AC5): a co-producer reads and sets only the exclusions of their own
// subscriptions (404 for anyone else's); the farm that delivers the basket reads them: its people with OFFER on the
// composition screen (US8), its people with DELIVERIES on the delivery screen (US6).
export function exclusionRouter(service: ExclusionService, subscriptions: SubscriptionService): Router {
  const router = Router();
  const own = (personId: string | undefined, subscriptionId: string) => subscriptions.own(personId ?? '', subscriptionId);

  // T7 review: a person who left the AMAP reads them but changes nothing.
  const ownAsMember = (personId: string | undefined, subscriptionId: string) => subscriptions.ownAsMember(personId ?? '', subscriptionId);

  // AC1, AC2: the exclusions of each basket of the co-producer's subscription, with the farm's products to choose from.
  router.get('/subscriptions/:subscriptionId/exclusions', async (req, res) => {
    const s = await own(req.actor?.personId, req.params.subscriptionId);
    res.json({ subscriptionId: s.id, baskets: await service.ofSubscription(s) });
  });

  // AC1, AC2, AC6: set (replace) the exclusions of one basket; an empty list removes them. Replacing, so PUT.
  router.put('/subscriptions/:subscriptionId/exclusions/:basketId', async (req, res) => {
    const s = await ownAsMember(req.actor?.personId, req.params.subscriptionId);
    res.json(await service.define(s, req.params.basketId, req.body ?? {}));
  });

  // AC6: remove every exclusion of one basket.
  router.delete('/subscriptions/:subscriptionId/exclusions/:basketId', async (req, res) => {
    const s = await ownAsMember(req.actor?.personId, req.params.subscriptionId);
    await service.clear(s, req.params.basketId);
    res.status(204).end();
  });

  // AC3, AC4: the farm defining the compositions of its period offer (US8).
  router.get('/producers/:producerId/period-offers/:periodOfferId/exclusions', async (req, res) => {
    res.json(await service.ofPeriodOffer(req.params.producerId, req.params.periodOfferId));
  });

  // AC3: the farm recording a delivery (US6).
  router.get('/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId/exclusions', async (req, res) => {
    res.json(await service.ofDelivery(req.params.producerId, req.params.periodId, req.params.deliveryDateId));
  });

  return router;
}
