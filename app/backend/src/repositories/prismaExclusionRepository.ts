import { Prisma, type PrismaClient } from '@prisma/client';
import { DomainError } from '../domain/types.js';
import type { Exclusion, ExclusionRepository } from '../domain/exclusion.js';

// PostgreSQL storage (Prisma) of US9. Same contract as the in-memory repository used in the tests.
export class PrismaExclusionRepository implements ExclusionRepository {
  constructor(private readonly db: PrismaClient) {}

  async listFor(coProducerId: string, basketId: string): Promise<Exclusion[]> {
    return this.list({ coProducerId, basketId });
  }

  async listByBasket(basketId: string): Promise<Exclusion[]> {
    return this.list({ basketId });
  }

  // Replaces the co-producer's exclusions in that basket, in one transaction.
  async replace(coProducerId: string, basketId: string, exclusions: Exclusion[]): Promise<void> {
    try {
      await this.write(coProducerId, basketId, exclusions);
    } catch (e) {
      // Two saves at once (two tabs) or a product deleted meanwhile: an answer the screen understands, not a 500.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new DomainError(409, 'CONCURRENT_CHANGE', 'the preferences changed at the same time: try again');
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new DomainError(422, 'UNKNOWN_PRODUCT', 'a product is no longer in the catalogue');
      }
      throw e;
    }
  }

  private async write(coProducerId: string, basketId: string, exclusions: Exclusion[]): Promise<void> {
    await this.db.$transaction([
      this.db.exclusion.deleteMany({ where: { coProducerId, basketId } }),
      ...exclusions.map((e, position) =>
        this.db.exclusion.create({
          data: {
            id: e.id,
            coProducerId,
            basketId,
            productId: e.productId,
            position,
            substitutes: { create: e.substituteProductIds.map((productId, i) => ({ productId, position: i })) },
          },
        }),
      ),
    ]);
  }

  private async list(where: { coProducerId?: string; basketId: string }): Promise<Exclusion[]> {
    const rows = await this.db.exclusion.findMany({
      where,
      orderBy: [{ coProducerId: 'asc' }, { position: 'asc' }],
      include: { substitutes: { orderBy: { position: 'asc' } } },
    });
    return rows.map((r) => ({
      id: r.id,
      coProducerId: r.coProducerId,
      basketId: r.basketId,
      productId: r.productId,
      substituteProductIds: r.substitutes.map((s) => s.productId),
    }));
  }
}
