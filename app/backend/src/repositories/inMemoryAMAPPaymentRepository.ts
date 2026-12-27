import type { AMAPPayment, AMAPPaymentRepository } from '../domain/accountStatement.js';

// US5 Sprint 2: payments through the AMAP, in memory (tests and createApp's defaults).
export class InMemoryAMAPPaymentRepository implements AMAPPaymentRepository {
  private payments: AMAPPayment[] = [];

  async add(p: AMAPPayment) {
    this.payments.push(p);
    return p;
  }
  async listByPeriod(periodId: string) {
    return this.payments.filter((p) => p.periodId === periodId).sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
  }
}
