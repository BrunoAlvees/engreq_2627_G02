import { Router } from 'express';
import { type BasketCompositionService, dateCompositionToJson } from '../domain/basketComposition.js';
import type { SubscriptionService } from '../domain/subscription.js';

// REST resources of US8 – basket composition on each delivery date (domain model D4).
// Who may call them: src/access/policy.ts (the farm's people with the OFFER permission define, publish and read the
// planning figures; a co-producer reads only their own subscription).
export function basketCompositionRouter(service: BasketCompositionService, subscriptions: SubscriptionService): Router {
  const router = Router();
  const base = '/producers/:producerId/period-offers/:periodOfferId/basket-compositions';

  // AC1, AC2: the composition of each basket of the offer on each of its dates (own, or the catalogue's).
  router.get(base, async (req, res) => {
    const { offer, compositions } = await service.list(req.params.producerId, req.params.periodOfferId);
    res.json({ periodOfferId: offer.id, periodId: offer.periodId, compositions: compositions.map(dateCompositionToJson) });
  });

  // AC1, AC6, AC7: define (or change) the composition of one basket on one date; replacing it, so PUT.
  router.put(`${base}/:basketId/:deliveryDateId`, async (req, res) => {
    const { producerId, periodOfferId, basketId, deliveryDateId } = req.params;
    res.json(dateCompositionToJson(await service.define(producerId, periodOfferId, basketId, deliveryDateId, req.body ?? {})));
  });

  // AC9: back to the catalogue composition on that date: the date's own composition is removed.
  router.delete(`${base}/:basketId/:deliveryDateId`, async (req, res) => {
    const { producerId, periodOfferId, basketId, deliveryDateId } = req.params;
    res.json(dateCompositionToJson(await service.restore(producerId, periodOfferId, basketId, deliveryDateId)));
  });

  // AC3: publish it: the co-producers subscribed to that basket on that date are told by email.
  router.post(`${base}/:basketId/:deliveryDateId/publication`, async (req, res) => {
    const { producerId, periodOfferId, basketId, deliveryDateId } = req.params;
    const r = await service.publish(producerId, periodOfferId, basketId, deliveryDateId);
    res.json({ composition: dateCompositionToJson(r.composition), notifications: r.notifications });
  });

  // AC4: the co-producer's own subscription: what each basket brings on each delivery (404 for anyone else's).
  router.get('/subscriptions/:subscriptionId/basket-compositions', async (req, res) => {
    const s = await subscriptions.own(req.actor?.personId ?? '', req.params.subscriptionId);
    res.json({ subscriptionId: s.id, compositions: (await service.ofSubscription(s)).map(dateCompositionToJson) });
  });

  // AC5: what the farm delivered per product on each recorded delivery date of a period.
  // AC10: for planning, what is subscribed per product on each delivery date still to come.
  for (const [resource, of] of [
    ['delivered-products', (p: string, per: string) => service.delivered(p, per)],
    ['subscribed-products', (p: string, per: string) => service.subscribed(p, per)],
  ] as const) {
    router.get(`/producers/:producerId/subscription-periods/:periodId/${resource}`, async (req, res) => {
      const { period, products } = await of(String(req.params.producerId), String(req.params.periodId));
      res.json({
        periodId: period.id,
        products: products.map((p) => ({ ...p, deliveryDate: { id: p.deliveryDate.id, date: p.deliveryDate.date.toString() } })),
      });
    });
  }

  return router;
}
