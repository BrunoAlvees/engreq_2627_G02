import { Prisma, type PrismaClient } from '@prisma/client';
import type { Payment, PaymentRepository } from '../domain/subscriptionPayment.js';

// US4 phase 2 payments in PostgreSQL. A checkout session is recorded once (unique column), even if the co-producer
// comes back from Stripe twice.
type Row = { id: string; subscriptionId: string; amountCents: number; checkoutSessionId: string; status: string; paidAt: Date };
const toPayment = (r: Row): Payment => ({
  id: r.id,
  subscriptionId: r.subscriptionId,
  amount: { cents: r.amountCents, currency: 'EUR' },
  checkoutSessionId: r.checkoutSessionId,
  status: r.status === 'PENDING' ? 'PENDING' : 'PAID',
  paidAt: r.paidAt,
});

export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(p: Payment) {
    try {
      return toPayment(
        await this.db.payment.create({
          data: { id: p.id, subscriptionId: p.subscriptionId, amountCents: p.amount.cents, checkoutSessionId: p.checkoutSessionId, status: p.status, paidAt: p.paidAt },
        }),
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return toPayment((await this.db.payment.findUnique({ where: { checkoutSessionId: p.checkoutSessionId } }))!);
      }
      throw e;
    }
  }
  async markPaid(id: string, paidAt: Date) {
    await this.db.payment.update({ where: { id }, data: { status: 'PAID', paidAt } });
  }
  async remove(id: string) {
    await this.db.payment.delete({ where: { id } });
  }
  async listBySubscription(subscriptionId: string) {
    return (await this.db.payment.findMany({ where: { subscriptionId }, orderBy: { paidAt: 'asc' } })).map(toPayment);
  }
}
