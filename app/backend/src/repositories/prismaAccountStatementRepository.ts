import type { PrismaClient } from '@prisma/client';
import { type AccountStatementRepository, HOLDER_KINDS, type HolderKind, type PeriodCalculation } from '../domain/accountStatement.js';

// US5 Sprint 2 (backlog B-07): the calculations and their statements in PostgreSQL, so a restart of the server no
// longer loses them. A new calculation of a period replaces the old one in one transaction (AC9).
const eur = (cents: number) => ({ cents, currency: 'EUR' as const });

export class PrismaAccountStatementRepository implements AccountStatementRepository {
  constructor(private readonly db: PrismaClient) {}

  async saveCalculation(c: PeriodCalculation) {
    const data = {
      calculatedAt: c.calculatedAt,
      paymentsWithAggregation: c.paymentCounts.withAggregation,
      paymentsWithoutAggregation: c.paymentCounts.withoutAggregation,
    };
    await this.db.$transaction([
      this.db.periodCalculation.upsert({ where: { periodId: c.periodId }, create: { periodId: c.periodId, ...data }, update: data }),
      this.db.accountStatement.deleteMany({ where: { periodId: c.periodId } }),
      this.db.accountStatement.createMany({
        data: c.statements.map((s, position) => ({
          id: s.id,
          periodId: c.periodId,
          holderKind: s.holder.kind,
          holderId: s.holder.id,
          holderName: s.holder.name,
          previousBalanceCents: s.previousBalance.cents,
          periodAmountCents: s.periodAmount.cents,
          paymentsCents: s.payments.cents,
          balanceCents: s.balance.cents,
          position,
        })),
      }),
    ]);
    return c;
  }

  async findCalculation(periodId: string): Promise<PeriodCalculation | undefined> {
    const row = await this.db.periodCalculation.findUnique({
      where: { periodId },
      include: { statements: { orderBy: { position: 'asc' } } },
    });
    if (!row) return undefined;
    return {
      periodId,
      calculatedAt: row.calculatedAt,
      paymentCounts: { withAggregation: row.paymentsWithAggregation, withoutAggregation: row.paymentsWithoutAggregation },
      statements: row.statements
        .filter((s) => (HOLDER_KINDS as readonly string[]).includes(s.holderKind))
        .map((s) => ({
          id: s.id,
          periodId,
          holder: { kind: s.holderKind as HolderKind, id: s.holderId, name: s.holderName },
          previousBalance: eur(s.previousBalanceCents),
          periodAmount: eur(s.periodAmountCents),
          payments: eur(s.paymentsCents),
          balance: eur(s.balanceCents),
        })),
    };
  }
}
