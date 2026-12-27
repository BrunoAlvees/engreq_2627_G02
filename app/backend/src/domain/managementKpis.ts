import { invalid, notFound } from './errors.js';
import { lineValue, type Money, type Subscription, type SubscriptionLine, type SubscriptionSource } from './accountStatement.js';
import type { DeliveryDate, SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';

// US7: "As a Manager I want to consult some KPIs critical for management, e.g. value delivered per producer per
// delivery and per period, average value subscribed per co-producer per delivery and per period" (brief, 1.3, item 7).
// The Manager is the AMAP Manager (Q7). KPIs and formulas decided on 08/12 (docs/tp2/Sprint1PlanEN.md, 2.1):
//   K1 value delivered per producer = Σ delivered quantity × reference price, per DeliveryDate and over the period;
//   K2 average value subscribed per co-producer = Σ subscribed value ÷ number of distinct co-producers with a line,
//      per DeliveryDate and over the period.
// Story file: _bmad-output/implementation-artifacts/us7-management-kpis.md
// Sprint 2 (brief v2, story file us7-kpis-sprint2.md) adds K8 here, from the same subscriptions:
//   K8 sales distribution per producer = Σ subscribed value of the producer (Q-US7-5, provisional: subscribed, not
//      delivered, as in US5), its share of the AMAP's total in the period, and that value ÷ the producer's number of
//      deliveries (delivery dates with at least one of its lines) (Q-US7-4, provisional: both readings).
// K6 (per product) and K7 (time co-producers stay) need other data: src/domain/managementKpisSprint2.ts.
// Subscriptions come from the same port as US5 (SubscriptionSource): US4 is not in main yet, and US6 fills in the
// delivered quantities. Nothing is stored: the KPIs are calculated each time they are read.

const eur = (cents: number): Money => ({ cents, currency: 'EUR' });

// Delivered value of a line (K1). A line not delivered yet (null) counts nothing. US6 may deliver more or less than
// subscribed ("positivas e negativas"), so any quantity from 0 upwards is accepted.
export function deliveredValue(line: SubscriptionLine): Money {
  const q = line.deliveredQuantity;
  if (q === null) return eur(0);
  if (typeof q !== 'number' || !Number.isFinite(q) || q < 0) {
    throw invalid('INVALID_SUBSCRIPTION', 'a delivered quantity must be 0 or more');
  }
  lineValue(line); // checks the subscribed quantity and the reference price
  return eur(Math.round(q * line.referencePrice.cents));
}

export interface ProducerDeliveryKpi {
  deliveryDate: DeliveryDate;
  delivered: Money;
  recorded: boolean; // false while no line of this producer on this date has a delivered quantity (US6)
}
export interface ProducerKpi {
  producer: { id: string; name: string };
  byDelivery: ProducerDeliveryKpi[];
  period: Money;
}
// K2 on one delivery date or over the period. average is null when nobody subscribed.
export interface SubscribedAverage {
  subscribed: Money;
  coProducers: number;
  average: Money | null;
}
// K8: one producer's sales in the period. sharePercent: of the AMAP's total, one decimal (0 when nothing was sold).
export interface ProducerSales {
  producer: { id: string; name: string };
  sales: Money;
  sharePercent: number;
  deliveries: number;
  salesPerDelivery: Money | null; // null without deliveries
}
export interface PeriodKpis {
  period: SubscriptionPeriod;
  deliveredByProducer: ProducerKpi[]; // K1, by producer name
  averageByDelivery: (SubscribedAverage & { deliveryDate: DeliveryDate })[]; // K2 per delivery
  averageOverPeriod: SubscribedAverage; // K2 over the period
  salesByProducer: ProducerSales[]; // K8, by producer name
  salesTotal: Money; // K8: the AMAP's sales in the period
}

const average = (subscribed: number, coProducers: Set<string>): SubscribedAverage => ({
  subscribed: eur(subscribed),
  coProducers: coProducers.size,
  average: coProducers.size === 0 ? null : eur(Math.round(subscribed / coProducers.size)),
});

// AC1, AC2, AC5: the KPIs of one period from its subscriptions.
export function calculateKpis(period: SubscriptionPeriod, subscriptions: Subscription[]): PeriodKpis {
  const dateIds = new Set(period.deliveryDates.map((d) => d.id));
  const delivered = new Map<string, { producer: { id: string; name: string }; byDate: Map<string, number>; recorded: Set<string> }>();
  const subscribedByDate = new Map<string, number>();
  const coProducersByDate = new Map<string, Set<string>>();
  const coProducersInPeriod = new Set<string>();
  let subscribedInPeriod = 0;
  const sales = new Map<string, { producer: { id: string; name: string }; cents: number; dates: Set<string> }>();

  for (const s of subscriptions) {
    if (s.periodId !== period.id) continue;
    if (!delivered.has(s.producer.id)) delivered.set(s.producer.id, { producer: s.producer, byDate: new Map(), recorded: new Set() });
    const k1 = delivered.get(s.producer.id)!;
    if (!sales.has(s.producer.id)) sales.set(s.producer.id, { producer: s.producer, cents: 0, dates: new Set() });
    const k8 = sales.get(s.producer.id)!;
    for (const line of s.lines) {
      if (!dateIds.has(line.deliveryDateId)) {
        throw invalid('INVALID_SUBSCRIPTION', 'a subscription line is on a date that is not a delivery date of the period');
      }
      const d = line.deliveryDateId;
      const value = lineValue(line).cents;
      subscribedByDate.set(d, (subscribedByDate.get(d) ?? 0) + value);
      if (!coProducersByDate.has(d)) coProducersByDate.set(d, new Set());
      coProducersByDate.get(d)!.add(s.coProducer.id);
      coProducersInPeriod.add(s.coProducer.id);
      subscribedInPeriod += value;
      k8.cents += value;
      if (line.subscribedQuantity > 0) k8.dates.add(d);

      k1.byDate.set(d, (k1.byDate.get(d) ?? 0) + deliveredValue(line).cents);
      if (line.deliveredQuantity !== null) k1.recorded.add(d);
    }
  }

  const deliveredByProducer = [...delivered.values()]
    .sort((a, b) => a.producer.name.localeCompare(b.producer.name))
    .map(({ producer, byDate, recorded }) => {
      const byDelivery = period.deliveryDates.map((deliveryDate) => ({
        deliveryDate,
        delivered: eur(byDate.get(deliveryDate.id) ?? 0),
        recorded: recorded.has(deliveryDate.id),
      }));
      return { producer, byDelivery, period: eur(byDelivery.reduce((sum, d) => sum + d.delivered.cents, 0)) };
    });

  return {
    period,
    deliveredByProducer,
    averageByDelivery: period.deliveryDates.map((deliveryDate) => ({
      deliveryDate,
      ...average(subscribedByDate.get(deliveryDate.id) ?? 0, coProducersByDate.get(deliveryDate.id) ?? new Set()),
    })),
    averageOverPeriod: average(subscribedInPeriod, coProducersInPeriod),
    salesByProducer: [...sales.values()]
      .sort((a, b) => a.producer.name.localeCompare(b.producer.name))
      .map(({ producer, cents, dates }) => ({
        producer,
        sales: eur(cents),
        sharePercent: subscribedInPeriod === 0 ? 0 : Math.round((cents / subscribedInPeriod) * 1000) / 10,
        deliveries: dates.size,
        salesPerDelivery: dates.size === 0 ? null : eur(Math.round(cents / dates.size)),
      })),
    salesTotal: eur(subscribedInPeriod),
  };
}

export class ManagementKpiService {
  constructor(
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod'>,
    private readonly subscriptions: SubscriptionSource,
  ) {}

  // AC4: unknown period → 404. A draft period has no subscriptions, so its KPIs are all zero.
  async forPeriod(periodId: string): Promise<PeriodKpis> {
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    return calculateKpis(period, await this.subscriptions.listSubscriptions(periodId));
  }
}

export function kpisToJson(k: PeriodKpis) {
  const date = (d: DeliveryDate) => ({ id: d.id, date: d.date.toString() });
  const avg = (a: SubscribedAverage) => ({ subscribed: a.subscribed, coProducers: a.coProducers, average: a.average });
  return {
    periodId: k.period.id,
    deliveryDates: k.period.deliveryDates.map(date),
    deliveredByProducer: k.deliveredByProducer.map((p) => ({
      producer: p.producer,
      byDelivery: p.byDelivery.map((d) => ({ deliveryDate: date(d.deliveryDate), delivered: d.delivered, recorded: d.recorded })),
      period: p.period,
    })),
    averageByDelivery: k.averageByDelivery.map((a) => ({ deliveryDate: date(a.deliveryDate), ...avg(a) })),
    averageOverPeriod: avg(k.averageOverPeriod),
    salesByProducer: k.salesByProducer,
    salesTotal: k.salesTotal,
  };
}
