import type { SupplyService } from '../src/domain/supply.js';

// Test setup: a farm that actively supplies an AMAP. Since task T7 (FR-08) a link becomes ACTIVE only after both
// sides agree: the AMAP's manager invites the farm and the farm accepts.
export async function activeSupply(supplies: SupplyService, amapId: string, producerId: string) {
  await supplies.changeByAmap(amapId, producerId, { status: 'INVITED' });
  await supplies.changeByFarm(producerId, amapId, { status: 'ACTIVE' });
}
