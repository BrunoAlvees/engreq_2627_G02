import type { BasketCompositionLine, PrismaClient } from '@prisma/client';
import type { BasketComposition, BasketCompositionRepository } from '../domain/basketComposition.js';
import type { BasketLine } from '../domain/types.js';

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
      lines: listOf(r.lines, false),
      publishedLines: listOf(r.lines, true),
    };
  }

  // Creates the composition or replaces both lists of lines, in one transaction.
  async save(c: BasketComposition): Promise<BasketComposition> {
    const rows = (lines: BasketLine[] | null, published: boolean) =>
      (lines ?? []).map((l, position) => ({ productId: l.productId, amount: l.quantity.amount, unit: l.quantity.unit, position, published }));
    const lines = [...rows(c.lines, false), ...rows(c.publishedLines, true)];
    await this.db.$transaction([
      this.db.basketComposition.upsert({
        where: { basketId_deliveryDateId: { basketId: c.basketId, deliveryDateId: c.deliveryDateId } },
        create: { id: c.id, basketId: c.basketId, deliveryDateId: c.deliveryDateId, publishedAt: c.publishedAt },
        update: { publishedAt: c.publishedAt },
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

// One of the two lists of a composition (the producer's or the published one); an empty list is none.
function listOf(rows: BasketCompositionLine[], published: boolean): BasketLine[] | null {
  const lines = rows.filter((l) => l.published === published).map((l) => ({ productId: l.productId, quantity: { amount: Number(l.amount), unit: l.unit } }));
  return lines.length > 0 ? lines : null;
}
