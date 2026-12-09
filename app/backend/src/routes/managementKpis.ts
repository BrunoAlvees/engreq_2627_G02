import { Router } from 'express';
import { kpisToJson, type ManagementKpiService } from '../domain/managementKpis.js';

// REST resource of US7: the management KPIs of a subscription period (K1 and K2, docs/tp2/Sprint1PlanEN.md 2.1).
// Only a manager of the period's AMAP may read them (T6 rule in src/access/policy.ts). Calculated on each read.
export function managementKpiRouter(service: ManagementKpiService): Router {
  const router = Router();

  // AC1, AC2: 200 with K1 (value delivered per producer) and K2 (average value subscribed per co-producer);
  // AC4: 404 unknown period; AC5: 422 invalid subscription data.
  router.get('/subscription-periods/:id/kpis', async (req, res) => res.json(kpisToJson(await service.forPeriod(req.params.id))));

  return router;
}
