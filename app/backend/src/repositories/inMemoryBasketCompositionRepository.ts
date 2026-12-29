import type { BasketComposition, BasketCompositionRepository } from '../domain/basketComposition.js';
import type { BasketLine } from '../domain/types.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryBasketCompositionRepository implements BasketCompositionRepository {
  private compositions: BasketComposition[] = [];

  async find(basketId: string, deliveryDateId: string) {
    const c = this.compositions.find((x) => x.basketId === basketId && x.deliveryDateId === deliveryDateId);
    return c && copy(c);
  }
  async save(c: BasketComposition) {
    this.compositions = this.compositions.filter((x) => !(x.basketId === c.basketId && x.deliveryDateId === c.deliveryDateId));
    this.compositions.push(copy(c));
    return copy(c);
  }
  async usesProduct(productId: string) {
    return this.compositions.some((c) => [...(c.lines ?? []), ...(c.publishedLines ?? [])].some((l) => l.productId === productId));
  }
}

const copyLines = (lines: BasketLine[] | null) => lines && lines.map((l) => ({ ...l, quantity: { ...l.quantity } }));
const copy = (c: BasketComposition): BasketComposition => ({ ...c, lines: copyLines(c.lines), publishedLines: copyLines(c.publishedLines) });
