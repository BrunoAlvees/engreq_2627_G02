import type { PrismaClient } from '@prisma/client';
import type { Supply, SupplyRepository } from '../domain/supply.js';

// PostgreSQL storage of the Producer "supplies" AMAP links (proposal P6).
export class PrismaSupplyRepository implements SupplyRepository {
  constructor(private readonly db: PrismaClient) {}

  async find(producerId: string, amapId: string) {
    return (await this.db.supply.findUnique({ where: { producerId_amapId: { producerId, amapId } } })) ?? undefined;
  }
  // One transaction, so that two calls at the same time cannot both say "created".
  async save(supply: Supply) {
    return this.db.$transaction(async (tx) => {
      const key = { producerId_amapId: { producerId: supply.producerId, amapId: supply.amapId } };
      const existed = (await tx.supply.findUnique({ where: key })) !== null;
      const saved = await tx.supply.upsert({ where: key, create: supply, update: { active: supply.active } });
      return { supply: saved, created: !existed };
    });
  }
  listByAmap(amapId: string) {
    return this.db.supply.findMany({ where: { amapId } });
  }
  listByProducer(producerId: string) {
    return this.db.supply.findMany({ where: { producerId } });
  }
}
