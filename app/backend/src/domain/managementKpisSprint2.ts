import type { AccessRepository } from './access.js';
import { type BasketCompositionService, inUnit } from './basketComposition.js';
import type { CalendarDate } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { notFound } from './errors.js';
import type { SubscriptionRepository } from './subscription.js';
import type { SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Money, Quantity } from './types.js';

// US7, Sprint 2: the KPIs added by brief v2 (1.3, US7): "peso e valor entregue por produto, tempo médio de permanência
// dos coprodutores, distribuição de vendas (...) por produtor tendo em conta número de entregas".
// Story file: _bmad-output/implementation-artifacts/us7-kpis-sprint2.md. K8 is with K1 and K2 (managementKpis.ts),
// because it reads the same subscriptions; K6 and K7 need other data and live here:
//   K6 quantity and value delivered per Product in a period (D4: a basket is broken into its products with the
//      composition of each delivery date, US8);
//   K7 average time the AMAP's co-producers stay (T7: joinedOn and leftOn of each CoProducer).
// Like K1 and K2, nothing is stored: they are calculated on each read.

const eur = (cents: number): Money => ({ cents, currency: 'EUR' });
const round3 = (n: number) => Math.round(n * 1000) / 1000;

// Q-US7-1 (provisional): only kg and g are weights, and grams are added as kilos. Every other product is counted in
// its own unit (unit, dozen, bunch, litre, millilitre).
export function inBaseUnit(q: Quantity): Quantity {
  return q.unit === 'G' ? { amount: round3(q.amount / 1000), unit: 'KG' } : q;
}

// K6: one Product of one producer over the period.
export interface ProductDelivered {
  product: { id: string; name: string };
  producer: { id: string; name: string };
  quantity: Quantity; // simple offers and basket contents together (AC-K6a)
  simpleOffersValue: Money; // AC-K6b: value delivered through simple offers only (Q-US7-2, provisional)
}
// K6: a basket is shown as one line with its own value (Q-US7-2, provisional); its products are in the quantities.
export interface BasketDelivered {
  basket: { id: string; name: string };
  producer: { id: string; name: string };
  delivered: number; // baskets delivered in the period
  value: Money; // delivered baskets × reference price (as in K1)
}
export interface ProductKpis {
  period: SubscriptionPeriod;
  products: ProductDelivered[]; // by producer, then product name
  baskets: BasketDelivered[];
}

// K7 (AC-K7). Q-US7-3 (provisional): from the joining date to the leaving date, or to today for those still in;
// every co-producer of the AMAP counts, current and past.
export interface CoProducerStay {
  coProducers: number;
  current: number;
  left: number;
  averageDays: number | null; // null when the AMAP has no co-producers
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetween = (from: CalendarDate, to: CalendarDate) => Math.round((to.toUtcDate().getTime() - from.toUtcDate().getTime()) / DAY_MS);

export function coProducerStay(members: { joinedOn: CalendarDate; leftOn: CalendarDate | null }[], today: CalendarDate): CoProducerStay {
  const days = members.map((m) => Math.max(0, daysBetween(m.joinedOn, m.leftOn ?? today)));
  const left = members.filter((m) => m.leftOn !== null).length;
  return {
    coProducers: members.length,
    current: members.length - left,
    left,
    averageDays: members.length === 0 ? null : Math.round((days.reduce((a, b) => a + b, 0) / members.length) * 10) / 10,
  };
}

export class ProductKpiService {
  constructor(
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod'>,
    private readonly subscriptions: Pick<SubscriptionRepository, 'listByPeriod'>,
    private readonly catalogue: Pick<CatalogueRepository, 'findProducer' | 'findProduct' | 'findSimpleOffer' | 'findBasket'>,
    private readonly compositions: Pick<BasketCompositionService, 'delivered'>,
  ) {}

  // AC-K6a, AC-K6b: only recorded deliveries count (US6), as in K1. Unknown period → 404.
  async forPeriod(periodId: string): Promise<ProductKpis> {
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    const subscriptions = await this.subscriptions.listByPeriod(period.id);
    const producerIds = [...new Set(subscriptions.map((s) => s.producerId))];
    const products = new Map<string, ProductDelivered>();
    const baskets = new Map<string, BasketDelivered>();

    for (const producerId of producerIds) {
      const p = await this.catalogue.findProducer(producerId);
      if (!p) continue;
      const producer = { id: p.id, name: p.name };
      // Quantities: the US8 calculation (baskets broken into products with the composition of each date).
      for (const row of (await this.compositions.delivered(producerId, period.id)).products) {
        const q = inBaseUnit(row.quantity);
        const key = `${producerId}:${row.productId}:${q.unit}`;
        const current = products.get(key);
        if (current) current.quantity = { amount: round3(current.quantity.amount + q.amount), unit: q.unit };
        else products.set(key, { product: { id: row.productId, name: row.productName }, producer, quantity: q, simpleOffersValue: eur(0) });
      }
      // Values: simple offers on their product's line; baskets as one line each.
      for (const s of subscriptions) {
        if (s.producerId !== producerId) continue;
        for (const l of s.lines) {
          if (!l.deliveredQuantity) continue;
          if (l.offerKind === 'simple') {
            const offer = await this.catalogue.findSimpleOffer(l.offerId);
            if (!offer) continue;
            const product = await this.catalogue.findProduct(offer.productId);
            // the same unit as its quantity row (US8 counts it in the product's unit when it converts)
            const counted = (product && inUnit(offer.packaging, product.unit)) || offer.packaging;
            const unit = inBaseUnit(counted).unit;
            const key = `${producerId}:${offer.productId}:${unit}`;
            // never drop a delivered value: without a quantity row (should not happen) it gets one with 0
            if (!products.has(key)) {
              products.set(key, { product: { id: offer.productId, name: product?.name ?? '' }, producer, quantity: { amount: 0, unit }, simpleOffersValue: eur(0) });
            }
            const row = products.get(key)!;
            row.simpleOffersValue = eur(row.simpleOffersValue.cents + Math.round(l.deliveredQuantity * offer.referencePrice.cents));
          } else {
            const basket = await this.catalogue.findBasket(l.offerId);
            if (!basket) continue;
            const key = `${producerId}:${basket.id}`;
            const row = baskets.get(key) ?? { basket: { id: basket.id, name: basket.name }, producer, delivered: 0, value: eur(0) };
            row.delivered += l.deliveredQuantity;
            row.value = eur(row.value.cents + Math.round(l.deliveredQuantity * basket.referencePrice.cents));
            baskets.set(key, row);
          }
        }
      }
    }
    const byName = <T extends { producer: { name: string } }>(name: (x: T) => string) => (a: T, b: T) =>
      a.producer.name.localeCompare(b.producer.name, 'pt') || name(a).localeCompare(name(b), 'pt');
    return {
      period,
      products: [...products.values()].sort(byName((r) => r.product.name)),
      baskets: [...baskets.values()].sort(byName((r) => r.basket.name)),
    };
  }
}

export class CoProducerStayService {
  constructor(
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findAmap'>,
    private readonly people: Pick<AccessRepository, 'listCoProducers'>,
    private readonly today: () => CalendarDate,
  ) {}

  // AC-K7. Unknown AMAP → 404 (over HTTP the access rule answers 403 first: nobody manages an unknown AMAP).
  async forAmap(amapId: string): Promise<CoProducerStay> {
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    return coProducerStay(await this.people.listCoProducers(amapId), this.today());
  }
}

export function productKpisToJson(k: ProductKpis) {
  return { periodId: k.period.id, products: k.products, baskets: k.baskets };
}
