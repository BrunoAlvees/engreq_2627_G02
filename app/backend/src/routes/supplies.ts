import { Router } from 'express';
import { can } from '../access/policy.js';
import type { SupplyService } from '../domain/supply.js';
import { DomainError } from '../domain/types.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// Proposal P6: which producers supply which AMAP. Task T7 (FR-08): each side has its own address for the same link,
// so the access rules (src/access/policy.ts) can say who may call it: the AMAP's managers under /amaps, the farm's
// people with MEMBERS under /producers.
export function supplyRouter(service: SupplyService, events: NotificationEvents): Router {
  const router = Router();
  const isApplication = async (producerId: string, amapId: string) =>
    (await service.amapsOf(producerId)).some((s) => s.amap.id === amapId && s.status === 'APPLIED');

  // The AMAP's side: invite a farm (201), approve its application, make it inactive or active again (200).
  router.put('/amaps/:amapId/producers/:producerId', async (req, res) => {
    const { amapId, producerId } = req.params;
    const applied = await isApplication(producerId, amapId).catch(() => false); // unknown farm: the service answers 404
    const { supply, created } = await service.changeByAmap(amapId, producerId, req.body ?? {});
    if (applied && supply.status === 'ACTIVE') await events.farmDecided(amapId, producerId, true);
    if (applied && supply.status === 'REJECTED') await events.farmDecided(amapId, producerId, false, supply.rejectionReason ?? undefined);
    res.status(created ? 201 : 200).json(supply);
  });
  // Withdraw an invitation. An application is rejected with PUT { status: 'REJECTED', reason } (T7 review).
  router.delete('/amaps/:amapId/producers/:producerId', async (req, res) => {
    const { amapId, producerId } = req.params;
    const applied = await isApplication(producerId, amapId).catch(() => false);
    if (applied) throw new DomainError(409, 'REASON_REQUIRED', 'reject an application with the reason');
    await service.removePending(amapId, producerId);
    res.status(204).end();
  });
  // The producers of one AMAP, with the status of each link (and the text of an application).
  // Rejections (and their reasons) are only for the AMAP's managers and, below, for the farm.
  router.get('/amaps/:amapId/producers', async (req, res) => {
    const all = await service.suppliersOf(req.params.amapId);
    const manages = !!req.actor && can.manage(req.actor, req.params.amapId);
    res.json(manages ? all : all.filter((s) => s.status !== 'REJECTED').map((s) => ({ ...s, rejectionReason: null, rejectedAt: null })));
  });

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
  router.get('/producers/:producerId/amaps', async (req, res) => {
    const all = await service.amapsOf(req.params.producerId);
    const ofFarm = !!req.actor && can.farm(req.actor, req.params.producerId, 'MEMBERS');
    res.json(ofFarm ? all : all.filter((s) => s.status !== 'REJECTED').map((s) => ({ ...s, rejectionReason: null, rejectedAt: null })));
  });

  return router;
}
