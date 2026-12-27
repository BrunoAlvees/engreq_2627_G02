import { Prisma, type PrismaClient } from '@prisma/client';
import { CalendarDate, DateRange } from '../domain/calendarDate.js';
import type { Region } from '../domain/region.js';
import {
  type AMAP,
  type DeliveryDate,
  duplicateDeliveryDate,
  type SubscriptionPeriod,
  type SubscriptionPeriodRepository,
  type SubscriptionPeriodStatus,
} from '../domain/subscriptionPeriod.js';

// PostgreSQL storage (Prisma). Same contract as the in-memory repository used in the tests.
type DeliveryDateRow = { id: string; periodId: string; date: Date };
type PeriodRow = {
  id: string;
  amapId: string;
  startDate: Date;
  endDate: Date;
  status: SubscriptionPeriodStatus;
  subscriptionDeadline: Date | null;
  deliveryDates: DeliveryDateRow[];
};

const toDeliveryDate = (r: DeliveryDateRow): DeliveryDate => ({
  id: r.id,
  periodId: r.periodId,
  date: CalendarDate.fromUtcDate(r.date),
});

const toPeriod = (r: PeriodRow): SubscriptionPeriod => ({
  id: r.id,
  amapId: r.amapId,
  dates: DateRange.of(CalendarDate.fromUtcDate(r.startDate), CalendarDate.fromUtcDate(r.endDate)),
  status: r.status,
  deliveryDates: r.deliveryDates.map(toDeliveryDate),
  subscriptionDeadline: r.subscriptionDeadline ? CalendarDate.fromUtcDate(r.subscriptionDeadline) : null,
});

const withDates = { deliveryDates: { orderBy: { date: 'asc' } } } as const;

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
  async setAmapRegion(id: string, region: Region | null) {
    const { count } = await this.db.aMAP.updateMany({ where: { id }, data: { region } });
    return count > 0;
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
      include: withDates,
    });
    return toPeriod(row);
  }
  async findPeriod(id: string) {
    const row = await this.db.subscriptionPeriod.findUnique({ where: { id }, include: withDates });
    return row ? toPeriod(row) : undefined;
  }
  async listPeriods(amapId: string) {
    const rows = await this.db.subscriptionPeriod.findMany({
      where: { amapId },
      orderBy: { startDate: 'asc' },
      include: withDates,
    });
    return rows.map(toPeriod);
  }

  async addDeliveryDate(d: DeliveryDate) {
    try {
      const row = await this.db.deliveryDate.create({
        data: { id: d.id, periodId: d.periodId, date: d.date.toUtcDate() },
      });
      return toDeliveryDate(row);
    } catch (err) {
      // Unique constraint (periodId, date): two requests added the same date at the same time (AC3).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw duplicateDeliveryDate(d.date);
      throw err;
    }
  }
  // deleteMany: a date already removed by another request gives false (404), not a Prisma error (500).
  async removeDeliveryDate(periodId: string, id: string) {
    const { count } = await this.db.deliveryDate.deleteMany({ where: { id, periodId } });
    return count === 1;
  }

  async updatePeriodDates(id: string, dates: DateRange) {
    const { count } = await this.db.subscriptionPeriod.updateMany({
      where: { id, status: 'DRAFT' },
      data: { startDate: dates.start.toUtcDate(), endDate: dates.end.toUtcDate() },
    });
    return count === 1;
  }
  // The dates go first (foreign key), in one transaction with the period.
  async deletePeriod(id: string) {
    return this.db.$transaction(async (tx) => {
      const draft = await tx.subscriptionPeriod.findFirst({ where: { id, status: 'DRAFT' } });
      if (!draft) return false;
      await tx.deliveryDate.deleteMany({ where: { periodId: id } });
      await tx.subscriptionPeriod.delete({ where: { id } });
      return true;
    });
  }

  async setSubscriptionDeadline(id: string, deadline: CalendarDate | null) {
    const { count } = await this.db.subscriptionPeriod.updateMany({ where: { id }, data: { subscriptionDeadline: deadline?.toUtcDate() ?? null } });
    return count === 1;
  }
  // Conditional update: only one of two simultaneous "open" requests changes the row, so producers are emailed once.
  async openPeriod(id: string) {
    const { count } = await this.db.subscriptionPeriod.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'OPEN' } });
    return count === 1;
  }
}
