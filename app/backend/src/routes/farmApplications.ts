import { Router } from 'express';
import type { AccessService } from '../domain/access.js';
import type { FarmApplication, FarmApplicationService } from '../domain/farmApplication.js';
import type { SubscriptionPeriodRepository } from '../domain/subscriptionPeriod.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// REST resources of FR-08: applications of farms not on the platform yet. Who may call each one: src/access/policy.ts.
export function farmApplicationRouter(
  service: FarmApplicationService,
  events: NotificationEvents,
  people: Pick<AccessService, 'findPersonById'>,
  periods: Pick<SubscriptionPeriodRepository, 'findAmap'>,
): Router {
  const router = Router();
  // The AMAP and the applicant by name, for the two lists.
  const view = async (a: FarmApplication) => {
    const person = await people.findPersonById(a.personId);
    return {
      id: a.id,
      amap: await periods.findAmap(a.amapId),
      person: person && { name: person.name, email: person.email },
      farmName: a.farmName,
      region: a.region,
      mainProducts: a.mainProducts,
      farmingMethod: a.farmingMethod,
      status: a.status,
      rejectionReason: a.rejectionReason,
      requestedAt: a.requestedAt.toISOString(),
      decidedAt: a.decidedAt?.toISOString() ?? null,
    };
  };

  router.post('/amaps/:amapId/farm-applications', async (req, res) => {
    const created = await service.apply(req.actor!.personId, req.params.amapId, req.body ?? {});
    await events.farmApplied(created);
    res.status(201).location(`/api/me/farm-applications`).json(await view(created));
  });
  // ?status=PENDING (default) or REJECTED
  router.get('/amaps/:amapId/farm-applications', async (req, res) =>
    res.json(await Promise.all((await service.ofAmap(req.params.amapId, req.query.status)).map(view))),
  );
  router.patch('/amaps/:amapId/farm-applications/:applicationId', async (req, res) => {
    const decided = await service.decide(req.params.amapId, req.params.applicationId, req.body?.status, req.body?.reason);
    await events.farmApplicationDecided(decided);
    res.json(await view(decided));
  });
  router.get('/me/farm-applications', async (req, res) => res.json(await Promise.all((await service.mine(req.actor!.personId)).map(view))));

  return router;
}
