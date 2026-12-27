import type { CalendarDate, DateRange } from '../domain/calendarDate.js';
import type { Region } from '../domain/region.js';
import {
  type AMAP,
  type DeliveryDate,
  duplicateDeliveryDate,
  type SubscriptionPeriod,
  type SubscriptionPeriodRepository,
} from '../domain/subscriptionPeriod.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemorySubscriptionPeriodRepository implements SubscriptionPeriodRepository {
  private amaps: AMAP[] = [];
  private periods: Omit<SubscriptionPeriod, 'deliveryDates'>[] = [];
  private deliveryDates: DeliveryDate[] = [];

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
  async setAmapRegion(id: string, region: Region | null) {
    const amap = this.amaps.find((a) => a.id === id);
    if (!amap) return false;
    amap.region = region;
    return true;
  }

  async addPeriod(p: SubscriptionPeriod) {
    const { deliveryDates: _ignored, ...period } = p;
    this.periods.push(period);
    return this.withDates(period);
  }
  async findPeriod(id: string) {
    const period = this.periods.find((p) => p.id === id);
    return period ? this.withDates(period) : undefined;
  }
  async listPeriods(amapId: string) {
    return this.periods
      .filter((p) => p.amapId === amapId)
      .sort((a, b) => a.dates.start.compareTo(b.dates.start))
      .map((p) => this.withDates(p));
  }

  // Same rule as the unique constraint (periodId, date) in PostgreSQL.
  async addDeliveryDate(d: DeliveryDate) {
    if (this.deliveryDates.some((x) => x.periodId === d.periodId && x.date.compareTo(d.date) === 0)) {
      throw duplicateDeliveryDate(d.date);
    }
    this.deliveryDates.push(d);
    return d;
  }
  async removeDeliveryDate(periodId: string, id: string) {
    const before = this.deliveryDates.length;
    this.deliveryDates = this.deliveryDates.filter((d) => !(d.id === id && d.periodId === periodId));
    return this.deliveryDates.length < before;
  }

  async updatePeriodDates(id: string, dates: DateRange) {
    const period = this.periods.find((p) => p.id === id);
    if (!period || period.status !== 'DRAFT') return false;
    period.dates = dates;
    return true;
  }
  async deletePeriod(id: string) {
    const period = this.periods.find((p) => p.id === id);
    if (!period || period.status !== 'DRAFT') return false;
    this.periods = this.periods.filter((p) => p.id !== id);
    this.deliveryDates = this.deliveryDates.filter((d) => d.periodId !== id);
    return true;
  }

  async openPeriod(id: string) {
    const period = this.periods.find((p) => p.id === id);
    if (!period || period.status !== 'DRAFT') return false;
    period.status = 'OPEN';
    return true;
  }

  async setSubscriptionDeadline(id: string, deadline: CalendarDate | null) {
    const period = this.periods.find((p) => p.id === id);
    if (!period) return false;
    period.subscriptionDeadline = deadline;
    return true;
  }

  private withDates(p: Omit<SubscriptionPeriod, 'deliveryDates'>): SubscriptionPeriod {
    const deliveryDates = this.deliveryDates
      .filter((d) => d.periodId === p.id)
      .sort((a, b) => a.date.compareTo(b.date));
    return { ...p, deliveryDates };
  }
}
