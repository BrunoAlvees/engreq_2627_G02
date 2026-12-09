import { Router } from 'express';
import type { SupplyService } from '../domain/supply.js';

// Proposal P6: which producers supply which AMAP. Until T6 (authentication and roles, João) anyone can call these.
export function supplyRouter(service: SupplyService): Router {
  const router = Router();

  // Link a producer to an AMAP (201 the first time) or change whether it is active there (200).
  router.put('/amaps/:amapId/producers/:producerId', async (req, res) => {
    const { supply, created } = await service.setSupply(req.params.amapId, req.params.producerId, req.body ?? {});
    res.status(created ? 201 : 200).json(supply);
  });
  // The producers of one AMAP, with whether each is active there.
  router.get('/amaps/:amapId/producers', async (req, res) => res.json(await service.suppliersOf(req.params.amapId)));
  // The AMAPs one producer supplies.
  router.get('/producers/:producerId/amaps', async (req, res) => res.json(await service.amapsOf(req.params.producerId)));

  return router;
}
