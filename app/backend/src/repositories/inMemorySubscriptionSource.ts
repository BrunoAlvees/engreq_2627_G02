import type { Subscription, SubscriptionSource } from '../domain/accountStatement.js';

// US4 (co-producer subscriptions) is not in main yet, so US5 reads subscriptions from here (story file A1).
// The tests add subscriptions with payments; in production it starts empty until US4's adapter replaces it.
export class InMemorySubscriptionSource implements SubscriptionSource {
  private subscriptions: Subscription[] = [];

  add(s: Subscription) {
    this.subscriptions.push(s);
  }
  async listSubscriptions(periodId: string) {
    return this.subscriptions.filter((s) => s.periodId === periodId);
  }
}
