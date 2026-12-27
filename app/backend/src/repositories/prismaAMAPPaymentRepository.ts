import type { PrismaClient } from '@prisma/client';
import { AMAP_PAYMENT_METHODS, type AMAPPayment, type AMAPPaymentMethod, type AMAPPaymentRepository } from '../domain/accountStatement.js';

// US5 Sprint 2: payments through the AMAP in PostgreSQL. A row has a co-producer (paid the AMAP) or a producer
// (paid by the AMAP); the holder's current name is read with it.
const include = { coProducer: { include: { person: true } }, producer: true } as const;

export class PrismaAMAPPaymentRepository implements AMAPPaymentRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(p: AMAPPayment) {
    await this.db.aMAPPayment.create({
      data: {
        id: p.id,
        periodId: p.periodId,
        coProducerId: p.holder.kind === 'CO_PRODUCER' ? p.holder.id : null,
        producerId: p.holder.kind === 'PRODUCER' ? p.holder.id : null,
        amountCents: p.amount.cents,
        method: p.method,
        paidAt: p.paidAt,
      },
    });
    return p;
  }

  async listByPeriod(periodId: string): Promise<AMAPPayment[]> {
    const rows = await this.db.aMAPPayment.findMany({ where: { periodId }, include, orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((r) => ({
      id: r.id,
      periodId: r.periodId,
      holder: r.coProducerId
        ? { kind: 'CO_PRODUCER' as const, id: r.coProducerId, name: r.coProducer?.person.name ?? '' }
        : { kind: 'PRODUCER' as const, id: r.producerId ?? '', name: r.producer?.name ?? '' },
      amount: { cents: r.amountCents, currency: 'EUR' as const },
      method: (AMAP_PAYMENT_METHODS as readonly string[]).includes(r.method) ? (r.method as AMAPPaymentMethod) : 'CASH',
      paidAt: r.paidAt,
    }));
  }
}
