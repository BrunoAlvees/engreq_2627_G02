import { Router } from 'express';
import type { PublicOfferService } from '../domain/publicOffer.js';

// US10: the public, read-only resources (no sign-in). The access rules (src/access/policy.ts) let only GET through
// under /public; any change there is refused (AC5).
export function publicOfferRouter(service: PublicOfferService): Router {
  const router = Router();
  // AC1, AC2: the active AMAPs, optionally of one region (?region=PORTO).
  router.get('/public/amaps', async (req, res) => res.json(await service.activeAmaps(req.query.region)));
  // AC3: one active AMAP with its producers and their offer in the open period.
  router.get('/public/amaps/:amapId', async (req, res) => res.json(await service.amapOffer(req.params.amapId)));
  return router;
}
