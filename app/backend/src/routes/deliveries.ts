import { Router } from 'express';
import { deliveriesToJson, type DeliveryService, deliveryToJson } from '../domain/delivery.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// REST resource of US6 – Delivery Registration: what one producer (farm) delivers on each delivery date of a period.
// Who may call it: the farm's people with the DELIVERIES permission (src/access/policy.ts, task T6).
// T8: `events` tells each co-producer who received other quantities than subscribed (N7).
export function deliveryRouter(service: DeliveryService, events?: NotificationEvents): Router {
  const router = Router();
  const base = '/producers/:producerId/subscription-periods/:periodId/deliveries';

  // AC1: the farm's deliveries in the period (one per delivery date with subscriptions), recorded or not.
  router.get(base, async (req, res) => {
    res.json(deliveriesToJson(await service.list(req.params.producerId, req.params.periodId)));
  });

  // AC1: one delivery, with every co-producer's subscribed and delivered quantity.
  router.get(`${base}/:deliveryDateId`, async (req, res) => {
    res.json(deliveryToJson(await service.get(req.params.producerId, req.params.periodId, req.params.deliveryDateId)));
  });

  // AC2 to AC4: record or correct the delivered quantities of the whole delivery (idempotent, so PUT).
  router.put(`${base}/:deliveryDateId`, async (req, res) => {
    // the delivery as it was, for the notification; record answers the errors (404, 409) as before T8
    const before = events && (await service.get(req.params.producerId, req.params.periodId, req.params.deliveryDateId).catch(() => undefined));
    const d = await service.record(req.params.producerId, req.params.periodId, req.params.deliveryDateId, req.body ?? {});
    await events?.deliveryRecorded(d, before);
    res.json(deliveryToJson(d));
  });

  return router;
}
