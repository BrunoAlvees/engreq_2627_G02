import type { PrismaClient } from '@prisma/client';
import type { BasketComposition, BasketCompositionRepository } from '../domain/basketComposition.js';

// PostgreSQL storage (Prisma) of US8. Same contract as the in-memory repository used in the tests.
export class PrismaBasketCompositionRepository implements BasketCompositionRepository {
  constructor(private readonly db: PrismaClient) {}

  async find(basketId: string, deliveryDateId: string): Promise<BasketComposition | undefined> {
    const r = await this.db.basketComposition.findUnique({
      where: { basketId_deliveryDateId: { basketId, deliveryDateId } },
      include: { lines: { orderBy: { position: 'asc' } } },
    });
    if (!r) return undefined;
    return {
      id: r.id,
      basketId: r.basketId,
      deliveryDateId: r.deliveryDateId,
      publishedAt: r.publishedAt,
      changedAt: r.changedAt,
      lines: r.lines.map((l) => ({ productId: l.productId, quantity: { amount: Number(l.amount), unit: l.unit } })),
    };
  }

  // Creates the composition or replaces its lines, in one transaction.
  async save(c: BasketComposition): Promise<BasketComposition> {
    const lines = c.lines.map((l, position) => ({ productId: l.productId, amount: l.quantity.amount, unit: l.quantity.unit, position }));
    await this.db.$transaction([
      this.db.basketComposition.upsert({
        where: { basketId_deliveryDateId: { basketId: c.basketId, deliveryDateId: c.deliveryDateId } },
        create: { id: c.id, basketId: c.basketId, deliveryDateId: c.deliveryDateId, publishedAt: c.publishedAt, changedAt: c.changedAt },
        update: { publishedAt: c.publishedAt, changedAt: c.changedAt },
      }),
      this.db.basketCompositionLine.deleteMany({ where: { composition: { basketId: c.basketId, deliveryDateId: c.deliveryDateId } } }),
      this.db.basketComposition.update({
        where: { basketId_deliveryDateId: { basketId: c.basketId, deliveryDateId: c.deliveryDateId } },
        data: { lines: { create: lines } },
      }),
    ]);
    return c;
  }

  async usesProduct(productId: string): Promise<boolean> {
    return (await this.db.basketCompositionLine.count({ where: { productId } })) > 0;
  }
}
