import { Router } from 'express';
import { kpisToJson, type ManagementKpiService } from '../domain/managementKpis.js';
import { type CoProducerStayService, type ProductKpiService, productKpisToJson } from '../domain/managementKpisSprint2.js';

// REST resource of US7: the management KPIs of a subscription period (K1 and K2, docs/tp2/Sprint1PlanEN.md 2.1).
// Only a manager of the period's AMAP may read them (T6 rule in src/access/policy.ts). Calculated on each read.
// Sprint 2 (us7-kpis-sprint2.md): K8 joins K1 and K2 in the same resource; K6 (per product, of a period) and K7 (time
// co-producers stay, of an AMAP) are sub-resources, read by the same managers (AC-K9).
export function managementKpiRouter(service: ManagementKpiService, products: ProductKpiService, stay: CoProducerStayService): Router {
  const router = Router();

  // AC1, AC2: 200 with K1 (value delivered per producer) and K2 (average value subscribed per co-producer);
  // AC4: 404 unknown period; AC5: 422 invalid subscription data.
  router.get('/subscription-periods/:id/kpis', async (req, res) => res.json(kpisToJson(await service.forPeriod(req.params.id))));

  // AC-K6a, AC-K6b: quantity per product (simple offers and basket contents) and value through simple offers.
  router.get('/subscription-periods/:id/kpis/products', async (req, res) => res.json(productKpisToJson(await products.forPeriod(req.params.id))));
  // AC-K7: average time the AMAP's co-producers stay, and how many were counted.
  router.get('/amaps/:amapId/kpis/co-producer-stay', async (req, res) => res.json(await stay.forAmap(req.params.amapId)));

  return router;
}
