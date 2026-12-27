import { Router } from 'express';
import type { AccessService } from '../domain/access.js';
import type { JoiningService } from '../domain/joiningRequest.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// Task T7: accounts, joining an AMAP and leaving it. A joining request is a resource of the AMAP; its decision is a
// change of its status (PATCH). The access rules (src/access/policy.ts) say who may call each route.
// T8: `events` tells the AMAP's managers of a new request (N8) and the person of the decision (N9).
export function joiningRouter(access: AccessService, joining: JoiningService, events?: NotificationEvents): Router {
  const router = Router();

  // AC1 (creating an account) is POST /people in routes/sessions.ts, next to sign-in.
  // AC9: a visitor asks for a password link (always 202, whether or not the email has an account) and sets the new
  // password with it (204).
  router.post('/password-reset-requests', async (req, res) => {
    await access.requestPasswordReset(req.body ?? {});
    res.status(202).end();
  });
  router.post('/password-resets', async (req, res) => {
    await access.resetPassword(req.body ?? {});
    res.status(204).end();
  });

  // AC2, AC5: the signed-in person asks to join an AMAP and follows their requests.
  router.post('/amaps/:amapId/joining-requests', async (req, res) => {
    const created = await joining.request(req.actor!.personId, req.params.amapId, req.body ?? {});
    await events?.joiningRequested(created);
    res.status(201).location(`/api/amaps/${created.amap.id}/joining-requests/${created.id}`).json(created);
  });
  router.get('/me/joining-requests', async (req, res) => res.json(await joining.mine(req.actor!.personId)));

  // AC3, AC4: the AMAP's managers see the requests (?status=PENDING) and approve or reject each one.
  router.get('/amaps/:amapId/joining-requests', async (req, res) =>
    res.json(await joining.ofAmap(req.params.amapId, req.query.status)),
  );
  router.patch('/amaps/:amapId/joining-requests/:requestId', async (req, res) => {
    const decided = await joining.decide(req.params.amapId, req.params.requestId, req.actor!.personId, req.body ?? {});
    await events?.joiningDecided(decided);
    res.json(decided);
  });

  // AC7: the AMAP's managers see its co-producers (current and past) and record that one left, with the date.
  router.get('/amaps/:amapId/co-producers', async (req, res) => res.json(await access.coProducersOf(req.params.amapId)));
  router.patch('/amaps/:amapId/co-producers/:coProducerId', async (req, res) =>
    res.json(await access.recordLeaving(req.params.amapId, req.params.coProducerId, req.body ?? {})),
  );

  return router;
}
