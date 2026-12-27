import type { Exclusion, ExclusionRepository } from '../domain/exclusion.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryExclusionRepository implements ExclusionRepository {
  private exclusions: Exclusion[] = [];

  async listFor(coProducerId: string, basketId: string) {
    return this.exclusions.filter((e) => e.coProducerId === coProducerId && e.basketId === basketId).map(copy);
  }
  async listByBasket(basketId: string) {
    return this.exclusions.filter((e) => e.basketId === basketId).map(copy);
  }
  async replace(coProducerId: string, basketId: string, exclusions: Exclusion[]) {
    this.exclusions = this.exclusions.filter((e) => !(e.coProducerId === coProducerId && e.basketId === basketId));
    this.exclusions.push(...exclusions.map(copy));
  }
}

const copy = (e: Exclusion): Exclusion => ({ ...e, substituteProductIds: [...e.substituteProductIds] });
