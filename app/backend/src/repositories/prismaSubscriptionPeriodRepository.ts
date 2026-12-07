import type { PrismaClient } from '@prisma/client';
import { CalendarDate, DateRange } from '../domain/calendarDate.js';
import type { AMAP, SubscriptionPeriod, SubscriptionPeriodRepository, SubscriptionPeriodStatus } from '../domain/subscriptionPeriod.js';

// PostgreSQL storage (Prisma). Same contract as the in-memory repository used in the tests.
type PeriodRow = { id: string; amapId: string; startDate: Date; endDate: Date; status: SubscriptionPeriodStatus };

const toPeriod = (r: PeriodRow): SubscriptionPeriod => ({
  id: r.id,
  amapId: r.amapId,
  dates: DateRange.of(CalendarDate.fromUtcDate(r.startDate), CalendarDate.fromUtcDate(r.endDate)),
  status: r.status,
});

export class PrismaSubscriptionPeriodRepository implements SubscriptionPeriodRepository {
  constructor(private readonly db: PrismaClient) {}

  async addAmap(a: AMAP) {
    return this.db.aMAP.create({ data: a });
  }
  async findAmap(id: string) {
    return (await this.db.aMAP.findUnique({ where: { id } })) ?? undefined;
  }
  listAmaps() {
    return this.db.aMAP.findMany({ orderBy: { name: 'asc' } });
  }

  async addPeriod(p: SubscriptionPeriod) {
    const row = await this.db.subscriptionPeriod.create({
      data: {
        id: p.id,
        amapId: p.amapId,
        startDate: p.dates.start.toUtcDate(),
        endDate: p.dates.end.toUtcDate(),
        status: p.status,
      },
    });
    return toPeriod(row);
  }
  async findPeriod(id: string) {
    const row = await this.db.subscriptionPeriod.findUnique({ where: { id } });
    return row ? toPeriod(row) : undefined;
  }
  async listPeriods(amapId: string) {
    const rows = await this.db.subscriptionPeriod.findMany({ where: { amapId }, orderBy: { startDate: 'asc' } });
    return rows.map(toPeriod);
  }
}
