import { Router } from 'express';
import type { Actor } from '../domain/access.js';
import { type SubscriptionService, subscriptionToJson } from '../domain/subscription.js';

// US4 REST API. Who may call each route: src/access/policy.ts (co-producers of the period's AMAP, own subscriptions).
export function subscriptionRouter(service: SubscriptionService): Router {
  const router = Router();
  const personId = (actor: Actor | undefined) => actor?.personId ?? '';

  // AC1: the producers' offers of a period, to subscribe to.
  router.get('/subscription-periods/:id/period-offers', async (req, res) => {
    const { period, offers } = await service.listOffers(req.params.id);
    res.json({
      periodId: period.id,
      status: period.status,
      deliveryDates: period.deliveryDates.map((d) => ({ id: d.id, date: d.date.toString() })),
      offers,
    });
  });

  // AC6: my subscriptions in this period, with their value.
  router.get('/subscription-periods/:id/my-subscriptions', async (req, res) => {
    const mine = await service.mine(personId(req.actor), req.params.id);
    res.json(await Promise.all(mine.map(async (s) => subscriptionToJson(await service.priced(s)))));
  });

  // AC2 to AC5: subscribe to one producer's offer.
  router.post('/subscription-periods/:id/subscriptions', async (req, res) => {
    const s = await service.subscribe(personId(req.actor), req.params.id, req.body ?? {});
    res.status(201).location(`/api/subscriptions/${s.id}`).json(subscriptionToJson(await service.priced(s)));
  });

  // AC7: change or cancel it until its first delivery.
  router.put('/subscriptions/:subscriptionId', async (req, res) => {
    const s = await service.change(personId(req.actor), req.params.subscriptionId, req.body ?? {});
    res.json(subscriptionToJson(await service.priced(s)));
  });
  router.delete('/subscriptions/:subscriptionId', async (req, res) => {
    await service.cancel(personId(req.actor), req.params.subscriptionId);
    res.status(204).end();
  });

  return router;
}
