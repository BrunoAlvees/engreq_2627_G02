import type { Supply, SupplyRepository, SupplyStatus } from '../domain/supply.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemorySupplyRepository implements SupplyRepository {
  private supplies: Supply[] = [];

  async find(producerId: string, amapId: string) {
    const s = this.supplies.find((x) => x.producerId === producerId && x.amapId === amapId);
    return s && { ...s };
  }
  async save(supply: Supply, expected: SupplyStatus | undefined) {
    const index = this.supplies.findIndex((x) => x.producerId === supply.producerId && x.amapId === supply.amapId);
    if (this.supplies[index]?.status !== expected) return undefined;
    if (index >= 0) this.supplies[index] = { ...supply };
    else this.supplies.push({ ...supply });
    return { supply: { ...supply }, created: index < 0 };
  }
  async deletePending(producerId: string, amapId: string) {
    const before = this.supplies.length;
    this.supplies = this.supplies.filter(
      (x) => !(x.producerId === producerId && x.amapId === amapId && (x.status === 'APPLIED' || x.status === 'INVITED')),
    );
    return this.supplies.length < before;
  }
  async listByAmap(amapId: string) {
    return this.supplies.filter((x) => x.amapId === amapId).map((x) => ({ ...x }));
  }
  async listByProducer(producerId: string) {
    return this.supplies.filter((x) => x.producerId === producerId).map((x) => ({ ...x }));
  }
}
