import { Router } from 'express';
import type { SupplyService } from '../domain/supply.js';

// Proposal P6: which producers supply which AMAP. Task T7 (FR-08): each side has its own address for the same link,
// so the access rules (src/access/policy.ts) can say who may call it: the AMAP's managers under /amaps, the farm's
// people with MEMBERS under /producers.
export function supplyRouter(service: SupplyService): Router {
  const router = Router();

  // The AMAP's side: invite a farm (201), approve its application, make it inactive or active again (200).
  router.put('/amaps/:amapId/producers/:producerId', async (req, res) => {
    const { supply, created } = await service.changeByAmap(req.params.amapId, req.params.producerId, req.body ?? {});
    res.status(created ? 201 : 200).json(supply);
  });
  // Reject an application or withdraw an invitation.
  router.delete('/amaps/:amapId/producers/:producerId', async (req, res) => {
    await service.removePending(req.params.amapId, req.params.producerId);
    res.status(204).end();
  });
  // The producers of one AMAP, with the status of each link (and the text of an application).
  router.get('/amaps/:amapId/producers', async (req, res) => res.json(await service.suppliersOf(req.params.amapId)));

  // The farm's side: apply to an AMAP (201) or accept its invitation (200); decline it or withdraw the application.
  router.put('/producers/:producerId/amaps/:amapId', async (req, res) => {
    const { supply, created } = await service.changeByFarm(req.params.producerId, req.params.amapId, req.body ?? {});
    res.status(created ? 201 : 200).json(supply);
  });
  router.delete('/producers/:producerId/amaps/:amapId', async (req, res) => {
    await service.removePending(req.params.amapId, req.params.producerId);
    res.status(204).end();
  });
  // The AMAPs one producer is linked to.
  router.get('/producers/:producerId/amaps', async (req, res) => res.json(await service.amapsOf(req.params.producerId)));

  return router;
}
