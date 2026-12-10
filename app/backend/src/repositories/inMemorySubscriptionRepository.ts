import { alreadySubscribed, type Subscription, type SubscriptionRepository } from '../domain/subscription.js';

// US4 subscriptions in memory (tests and createApp's default). Same contract as the PostgreSQL repository.
export class InMemorySubscriptionRepository implements SubscriptionRepository {
  private subscriptions: Subscription[] = [];

  async add(s: Subscription) {
    if (this.subscriptions.some((x) => x.coProducer.id === s.coProducer.id && x.periodOfferId === s.periodOfferId)) {
      throw alreadySubscribed();
    }
    this.subscriptions.push(structuredClone(s));
    return structuredClone(s);
  }
  async update(s: Subscription) {
    this.subscriptions = this.subscriptions.map((x) => (x.id === s.id ? structuredClone(s) : x));
    return structuredClone(s);
  }
  async delete(id: string) {
    this.subscriptions = this.subscriptions.filter((x) => x.id !== id);
  }
  async find(id: string) {
    const s = this.subscriptions.find((x) => x.id === id);
    return s && structuredClone(s);
  }
  async listByPeriod(periodId: string) {
    return this.subscriptions.filter((x) => x.periodId === periodId).map((x) => structuredClone(x));
  }
  async hasSubscriptions(periodOfferId: string) {
    return this.subscriptions.some((x) => x.periodOfferId === periodOfferId);
  }
}
