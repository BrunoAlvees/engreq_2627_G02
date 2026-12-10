import type { Payment, PaymentRepository } from '../domain/subscriptionPayment.js';

// US4 phase 2 payments in memory (tests and createApp's default). Same contract as the PostgreSQL repository.
export class InMemoryPaymentRepository implements PaymentRepository {
  private payments: Payment[] = [];

  async add(p: Payment) {
    const existing = p.checkoutSessionId && this.payments.find((x) => x.checkoutSessionId === p.checkoutSessionId);
    if (existing) return structuredClone(existing);
    this.payments.push(structuredClone(p));
    return structuredClone(p);
  }
  async markPaid(id: string, paidAt: Date) {
    this.payments = this.payments.map((p) => (p.id === id ? { ...p, status: 'PAID', paidAt } : p));
  }
  async remove(id: string) {
    this.payments = this.payments.filter((p) => p.id !== id);
  }
  async listBySubscription(subscriptionId: string) {
    return this.payments.filter((p) => p.subscriptionId === subscriptionId).map((p) => structuredClone(p));
  }
}
