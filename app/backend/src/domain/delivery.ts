import type { CalendarDate } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { DomainError, invalid, notFound } from './errors.js';
import type { OfferKind } from './periodOffer.js';
import type { Subscription, SubscriptionRepository } from './subscription.js';
import type { DeliveryDate, SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Quantity } from './types.js';

// US6 – Delivery Registration: "Como Produtor quero registar as entregas de produtos, podendo alterar as quantidades
// face ao subscrito (alterações positivas e negativas)" (brief, 1.3, item 6).
// Names follow the domain model (D9): the delivered quantity is kept next to the subscribed one in the
// SubscriptionLine. There is no Delivery class: a delivery is the set of one producer's SubscriptionLines on one
// DeliveryDate (report 6.5, O4: recorded per delivery date, for every co-producer at once).
// Rules already decided: changes may be up or down, with no limit (plan Q5); they never change the amounts to pay or
// to receive (plan Q3, US5 AC5); the delivered value feeds K1 (US7). Story file:
// _bmad-output/implementation-artifacts/us6-delivery-registration.md

const MAX_QUANTITY = 2_147_483_647; // database column INTEGER, as the subscribed quantity

// One co-producer's line on the delivery: what was subscribed (US4) and what was delivered (null: not recorded yet).
export interface DeliveryLine {
  subscriptionId: string;
  coProducer: { id: string; name: string };
  offerKind: OfferKind;
  offerId: string;
  name: string; // product or basket name from the catalogue (US1)
  packaging: Quantity | null; // a simple offer's content (e.g. 1 dozen); null for a basket
  subscribedQuantity: number;
  deliveredQuantity: number | null;
}

// What one producer delivers to the AMAP on one delivery date.
export interface Delivery {
  period: SubscriptionPeriod;
  producerId: string;
  deliveryDate: DeliveryDate;
  recorded: boolean; // every line has a delivered quantity
  lines: DeliveryLine[]; // by co-producer name, then item name
}

// One row of the producer's list of deliveries in a period (mockup D06, "Entregas").
export interface DeliverySummary {
  deliveryDate: DeliveryDate;
  coProducers: number;
  subscribed: number; // Σ subscribed quantity (units of the offers)
  delivered: number | null; // Σ delivered quantity, null until the delivery is recorded
  changedLines: number; // lines where delivered ≠ subscribed
  recorded: boolean;
  recordable: boolean; // the delivery date has arrived
}

export interface DeliveryInput {
  lines?: unknown; // [{ subscriptionId, offerKind, offerId, deliveredQuantity }]
}

const periodNotOpen = () => new DomainError(409, 'PERIOD_NOT_OPEN', 'deliveries are only recorded in an open period');
const keyOf = (subscriptionId: string, offerKind: string, offerId: string) => `${subscriptionId}:${offerKind}:${offerId}`;

export class DeliveryService {
  constructor(
    private readonly subscriptions: Pick<SubscriptionRepository, 'listByPeriod' | 'update'>,
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod'>,
    private readonly catalogue: Pick<CatalogueRepository, 'findProducer' | 'findSimpleOffer' | 'findProduct' | 'findBasket'>,
    // US8: told when a delivery is recorded, so the baskets of that date keep the composition they were delivered with.
    private readonly onRecorded?: (producerId: string, periodId: string, deliveryDateId: string) => Promise<void>,
    // Today in Portugal: with it, a delivery is only recorded on its date or after (Sprint Review F3, backlog B-22).
    private readonly today?: () => CalendarDate,
  ) {}

  private arrived(date: CalendarDate): boolean {
    return !this.today || date.compareTo(this.today()) <= 0;
  }

  // AC1: the producer's deliveries in a period: one row per delivery date on which co-producers subscribed to it.
  async list(producerId: string, periodId: string): Promise<{ period: SubscriptionPeriod; deliveries: DeliverySummary[] }> {
    const { period, mine } = await this.load(producerId, periodId);
    const deliveries: DeliverySummary[] = [];
    for (const deliveryDate of period.deliveryDates) {
      const lines = mine.flatMap((s) => s.lines.filter((l) => l.deliveryDateId === deliveryDate.id).map((l) => ({ s, l })));
      if (lines.length === 0) continue;
      const recorded = lines.every(({ l }) => l.deliveredQuantity !== null);
      deliveries.push({
        deliveryDate,
        coProducers: new Set(lines.map(({ s }) => s.coProducer.id)).size,
        subscribed: lines.reduce((sum, { l }) => sum + l.subscribedQuantity, 0),
        delivered: recorded ? lines.reduce((sum, { l }) => sum + (l.deliveredQuantity ?? 0), 0) : null,
        changedLines: lines.filter(({ l }) => l.deliveredQuantity !== null && l.deliveredQuantity !== l.subscribedQuantity).length,
        recorded,
        recordable: this.arrived(deliveryDate.date),
      });
    }
    return { period, deliveries };
  }

  // AC1: one delivery: every co-producer's line on that date, with the subscribed and delivered quantity.
  async get(producerId: string, periodId: string, deliveryDateId: string): Promise<Delivery> {
    const { period, mine } = await this.load(producerId, periodId);
    const deliveryDate = this.requireDate(period, deliveryDateId);
    const lines = await this.linesOn(mine, deliveryDate.id);
    if (lines.length === 0) throw notFound('Delivery'); // nobody subscribed to this farm on this date
    return { period, producerId, deliveryDate, recorded: lines.every((l) => l.deliveredQuantity !== null), lines };
  }

  // AC2 to AC4: record (or correct) the delivered quantity of every line of the delivery. The whole delivery is sent,
  // so K1 never mixes recorded and missing lines of one producer on one date.
  async record(producerId: string, periodId: string, deliveryDateId: string, input: DeliveryInput): Promise<Delivery> {
    const { period, mine } = await this.load(producerId, periodId);
    const deliveryDate = this.requireDate(period, deliveryDateId);
    if (period.status !== 'OPEN') throw periodNotOpen();
    if (!this.arrived(deliveryDate.date)) {
      throw new DomainError(409, 'DELIVERY_NOT_YET', 'a delivery is recorded on its date or after it');
    }
    const expected = new Map<string, true>();
    for (const s of mine) for (const l of s.lines) if (l.deliveryDateId === deliveryDate.id) expected.set(keyOf(s.id, l.offerKind, l.offerId), true);
    if (expected.size === 0) throw notFound('Delivery');

    const raw = input.lines;
    if (!Array.isArray(raw)) throw invalid('INVALID_FIELD', 'lines must be a list');
    const delivered = new Map<string, number>();
    raw.forEach((item, i) => {
      const where = `lines[${i}]`;
      const { subscriptionId, offerKind, offerId, deliveredQuantity } = (item ?? {}) as Record<string, unknown>;
      const key = keyOf(String(subscriptionId), String(offerKind), String(offerId));
      if (!expected.has(key)) throw invalid('NOT_IN_DELIVERY', `${where} is not a line of this delivery`);
      if (delivered.has(key)) throw invalid('DUPLICATE_LINE', `${where} repeats a line`);
      // AC3: up or down, with no limit (plan Q5); 0 = not delivered (missing). Whole units of the offer, as subscribed.
      if (typeof deliveredQuantity !== 'number' || !Number.isInteger(deliveredQuantity) || deliveredQuantity < 0 || deliveredQuantity > MAX_QUANTITY) {
        throw invalid('INVALID_QUANTITY', `${where}.deliveredQuantity must be a whole number from 0`);
      }
      delivered.set(key, deliveredQuantity);
    });
    if (delivered.size !== expected.size) {
      throw invalid('INCOMPLETE_DELIVERY', 'every line of the delivery needs a delivered quantity');
    }

    // Only the delivered quantity changes; subscribed quantities, payment option and payments stay as they are (AC4).
    for (const s of mine) {
      let changed = false;
      const lines = s.lines.map((l) => {
        const q = l.deliveryDateId === deliveryDate.id ? delivered.get(keyOf(s.id, l.offerKind, l.offerId)) : undefined;
        if (q === undefined || q === l.deliveredQuantity) return l;
        changed = true;
        return { ...l, deliveredQuantity: q };
      });
      if (changed) await this.subscriptions.update({ ...s, lines });
    }
    await this.onRecorded?.(producerId, period.id, deliveryDate.id);
    return this.get(producerId, periodId, deliveryDateId);
  }

  private async load(producerId: string, periodId: string) {
    if (!(await this.catalogue.findProducer(producerId))) throw notFound('Producer');
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    const mine = (await this.subscriptions.listByPeriod(period.id)).filter((s) => s.producerId === producerId);
    return { period, mine };
  }

  private requireDate(period: SubscriptionPeriod, deliveryDateId: string): DeliveryDate {
    const d = period.deliveryDates.find((x) => x.id === deliveryDateId);
    if (!d) throw notFound('Delivery date');
    return d;
  }

  private async linesOn(subscriptions: Subscription[], deliveryDateId: string): Promise<DeliveryLine[]> {
    const lines: DeliveryLine[] = [];
    for (const s of subscriptions) {
      for (const l of s.lines) {
        if (l.deliveryDateId !== deliveryDateId) continue;
        const item = await this.describe(l.offerKind, l.offerId);
        lines.push({
          subscriptionId: s.id,
          coProducer: s.coProducer,
          offerKind: l.offerKind,
          offerId: l.offerId,
          ...item,
          subscribedQuantity: l.subscribedQuantity,
          deliveredQuantity: l.deliveredQuantity,
        });
      }
    }
    return lines.sort((a, b) => a.coProducer.name.localeCompare(b.coProducer.name, 'pt') || a.name.localeCompare(b.name, 'pt'));
  }

  private async describe(kind: OfferKind, id: string): Promise<{ name: string; packaging: Quantity | null }> {
    if (kind === 'composite') return { name: (await this.catalogue.findBasket(id))?.name ?? '', packaging: null };
    const o = await this.catalogue.findSimpleOffer(id);
    const p = o && (await this.catalogue.findProduct(o.productId));
    return { name: p?.name ?? '', packaging: o?.packaging ?? null };
  }
}

export function deliveryToJson(d: Delivery) {
  return {
    periodId: d.period.id,
    producerId: d.producerId,
    deliveryDate: { id: d.deliveryDate.id, date: d.deliveryDate.date.toString() },
    recorded: d.recorded,
    lines: d.lines,
  };
}

export function deliveriesToJson(r: { period: SubscriptionPeriod; deliveries: DeliverySummary[] }) {
  return {
    periodId: r.period.id,
    status: r.period.status,
    deliveries: r.deliveries.map((d) => ({ ...d, deliveryDate: { id: d.deliveryDate.id, date: d.deliveryDate.date.toString() } })),
  };
}
