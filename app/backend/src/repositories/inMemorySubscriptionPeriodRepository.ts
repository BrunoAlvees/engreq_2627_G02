import type { AMAP, SubscriptionPeriod, SubscriptionPeriodRepository } from '../domain/subscriptionPeriod.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemorySubscriptionPeriodRepository implements SubscriptionPeriodRepository {
  private amaps: AMAP[] = [];
  private periods: SubscriptionPeriod[] = [];

  async addAmap(a: AMAP) {
    this.amaps.push(a);
    return a;
  }
  async findAmap(id: string) {
    return this.amaps.find((a) => a.id === id);
  }
  async listAmaps() {
    return [...this.amaps].sort((a, b) => a.name.localeCompare(b.name));
  }
  async addPeriod(p: SubscriptionPeriod) {
    this.periods.push(p);
    return p;
  }
  async findPeriod(id: string) {
    return this.periods.find((p) => p.id === id);
  }
  async listPeriods(amapId: string) {
    return this.periods
      .filter((p) => p.amapId === amapId)
      .sort((a, b) => a.dates.start.compareTo(b.dates.start));
  }
}
