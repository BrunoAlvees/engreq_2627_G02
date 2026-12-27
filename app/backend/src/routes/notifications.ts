import { Router } from 'express';
import type { AccessService } from '../domain/access.js';
import { notificationToJson } from '../domain/notification.js';
import type { Notifier } from '../domain/notifier.js';

// T8 REST API. Who may call each route: src/access/policy.ts.
export function notificationRouter(notifier: Notifier, access: AccessService): Router {
  const router = Router();

  // AC4, AC5: the signed-in person's own notifications (those sent to their email), newest first.
  router.get('/me/notifications', async (req, res) => {
    const person = await access.findPerson(req.actor!.personId);
    res.json(person ? (await notifier.mine(person.email)).map(notificationToJson) : []);
  });

  // AC6: the notifications sent for one AMAP, with their result, for its managers.
  router.get('/amaps/:amapId/notifications', async (req, res) => {
    res.json((await notifier.ofAmap(req.params.amapId)).map(notificationToJson));
  });

  return router;
}
