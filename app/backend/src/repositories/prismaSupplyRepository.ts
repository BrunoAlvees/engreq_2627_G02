import { Prisma, type PrismaClient } from '@prisma/client';
import type { Supply, SupplyRepository, SupplyStatus } from '../domain/supply.js';

// PostgreSQL storage of the Producer "supplies" AMAP links (proposal P6).
export class PrismaSupplyRepository implements SupplyRepository {
  constructor(private readonly db: PrismaClient) {}

  async find(producerId: string, amapId: string) {
    return (await this.db.supply.findUnique({ where: { producerId_amapId: { producerId, amapId } } })) ?? undefined;
  }
  // Create-only, or an update conditional on the status read before, so two calls at the same time cannot both win.
  async save(supply: Supply, expected: SupplyStatus | undefined) {
    if (expected === undefined) {
      try {
        return { supply: await this.db.supply.create({ data: supply }), created: true };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return undefined;
        throw e;
      }
    }
    const { producerId, amapId } = supply;
    const { count } = await this.db.supply.updateMany({
      where: { producerId, amapId, status: expected },
      data: { status: supply.status, application: supply.application, rejectionReason: supply.rejectionReason, rejectedAt: supply.rejectedAt },
    });
    return count === 1 ? { supply: { ...supply }, created: false } : undefined;
  }
  async deletePending(producerId: string, amapId: string) {
    const { count } = await this.db.supply.deleteMany({ where: { producerId, amapId, status: { in: ['APPLIED', 'INVITED'] } } });
    return count === 1;
  }
  listByAmap(amapId: string) {
    return this.db.supply.findMany({ where: { amapId } });
  }
  listByProducer(producerId: string) {
    return this.db.supply.findMany({ where: { producerId } });
  }
}
