import { randomUUID } from 'node:crypto';
import type { Subscription as SubscriptionForAccounts, SubscriptionSource } from './accountStatement.js';
import { CalendarDate } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { DomainError, invalid, notFound } from './errors.js';
import { instalmentCount, type OfferKind, type PaymentOption, type PeriodOffer, type PeriodOfferLine, type PeriodOfferRepository } from './periodOffer.js';
import type { SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { isActiveSupply, type SupplyRepository } from './supply.js';
import type { Money, Quantity } from './types.js';

// US4: "As a Co-producer I want to subscribe to the offer created by the Producers, choosing the products and the
// quantities I want to receive on each date, and the form and splitting of the payment from the options available."
// Names follow the domain model (D9, D15): a Subscription is made by one CoProducer to one producer's PeriodOffer,
// with SubscriptionLines (one offer line on one delivery date, subscribed and delivered quantity) and the chosen
// PaymentOption. A co-producer who buys from two farms has two Subscriptions.
// Decided by Bruno on 10/12 (report 6.3, O1): a subscription can be changed or cancelled by the co-producer until its
// first delivery; after that it is a commitment for the period (interviews 06/10 and 10/11), and leaving or changing
// needs the AMAP management's approval (not built yet: phase 3, otherwise Sprint 2).

export interface SubscriptionLine {
  offerKind: OfferKind; // which catalogue offer (US1): a SimpleOffer or a Basket, as in the PeriodOfferLine
  offerId: string;
  deliveryDateId: string;
  subscribedQuantity: number; // whole units of the offer (boxes, baskets...), 1 or more
  deliveredQuantity: number | null; // recorded by the producer in US6; null until then
  // The catalogue price agreed when this offer was subscribed (29/12, changes the earlier "current prices" rule of
  // plan 2.1): a later price change in the catalogue does not change what the co-producer owes.
  referencePrice: Money;
}

export interface Subscription {
  id: string;
  periodId: string;
  periodOfferId: string;
  producerId: string;
  coProducer: { id: string; name: string }; // the CoProducer (membership of one AMAP), with the person's name
  paymentOptionId: string;
  lines: SubscriptionLine[]; // ordered by delivery date
  createdAt: Date;
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface SubscriptionRepository {
  // Fails with ALREADY_SUBSCRIBED (409) if the co-producer already has a subscription to that offer.
  add(s: Subscription): Promise<Subscription>;
  update(s: Subscription): Promise<Subscription>; // replaces the lines and the payment option
  delete(id: string): Promise<void>;
  find(id: string): Promise<Subscription | undefined>;
  listByPeriod(periodId: string): Promise<Subscription[]>;
  hasSubscriptions(periodOfferId: string): Promise<boolean>;
}

// Which CoProducer (membership of one AMAP) a signed-in person is (task T6).
export interface CoProducerDirectory {
  findCoProducer(personId: string, amapId: string): Promise<{ id: string; name: string } | undefined>;
  // also one who left the AMAP (T7 review)
  findMembership(personId: string, amapId: string): Promise<{ id: string; name: string; left: boolean } | undefined>;
}

export interface SubscriptionInput {
  periodOfferId?: unknown;
  paymentOptionId?: unknown;
  lines?: unknown; // [{ offerKind, offerId, deliveryDateId, quantity }]
}

// What the co-producer sees of an offer: the catalogue item with its name, photo and reference price.
export interface OfferItem {
  offerKind: OfferKind;
  offerId: string;
  name: string;
  description: string;
  photoUrl: string;
  packaging: Quantity | null; // a simple offer's content (e.g. 2 kg); null for a basket
  referencePrice: Money;
  deliveryDateIds: string[];
}
// MONTHLY options also say how many instalments there really are for each possible first delivery (D18, review D5),
// so the form shows the plan the server will make.
export type OptionForCoProducer = PaymentOption & { instalmentsByFirstDelivery?: Record<string, number> };
export interface OfferForCoProducer {
  periodOfferId: string;
  producer: { id: string; name: string; photoUrl: string | null };
  items: OfferItem[];
  paymentOptions: OptionForCoProducer[];
}

const MAX_QUANTITY = 2_147_483_647; // database column INTEGER

export const alreadySubscribed = () =>
  new DomainError(409, 'ALREADY_SUBSCRIBED', 'you already subscribed to this offer: change that subscription instead');
const periodNotOpen = () => new DomainError(409, 'PERIOD_NOT_OPEN', 'subscriptions are only made while the period is open');
const notACoProducer = () =>
  new DomainError(403, 'NOT_A_CO_PRODUCER', "only a co-producer of the period's AMAP can subscribe to its offers");
const locked = () =>
  new DomainError(
    409,
    'SUBSCRIPTION_LOCKED',
    'the first delivery of this subscription has passed: changing or leaving now needs the AMAP management',
  );

const alreadyPaid = () =>
  new DomainError(409, 'SUBSCRIPTION_PAID', 'this subscription has payments: to leave it, talk to the AMAP management');
const belowPaid = (paid: number) =>
  new DomainError(
    409,
    'TOTAL_BELOW_PAID',
    `the new total would be less than what is already paid (${(paid / 100).toFixed(2)} EUR): to lower it, talk to the AMAP management`,
  );

// Today in Portugal, where the AMAPs are (a delivery date is a day, not an instant).
export const todayInPortugal = () =>
  CalendarDate.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date()), 'today');

export class SubscriptionService {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly offers: PeriodOfferRepository,
    private readonly periods: SubscriptionPeriodRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly supplies: SupplyRepository,
    private readonly coProducers: CoProducerDirectory,
    private readonly today: () => CalendarDate = todayInPortugal,
    // Phase 2: what is paid or pending (Multibanco reference) on a subscription, in cents. With payments, the
    // co-producer can no longer cancel, and a change cannot bring the total below that amount (the money is the farm's;
    // US4 review D1, Jakub 12/12).
    private readonly paidOrPending: (subscriptionId: string) => Promise<number> = async () => 0,
  ) {}

  // The signed-in co-producer's own subscription (404 for anyone else's), for the payments (phase 2).
  async own(personId: string, id: string): Promise<Subscription> {
    return (await this.requireOwn(personId, id)).current;
  }

  // AC1: the offers of an open period, from the farms that actively supply the AMAP (P6), by farm name.
  async listOffers(periodId: string): Promise<{ period: SubscriptionPeriod; offers: OfferForCoProducer[] }> {
    const period = await this.requirePeriod(periodId);
    if (period.status !== 'OPEN') return { period, offers: [] };
    const result: OfferForCoProducer[] = [];
    for (const offer of await this.offersOfPeriod(period)) {
      const producer = await this.catalogue.findProducer(offer.producerId);
      if (!producer) continue;
      const items: OfferItem[] = [];
      for (const line of offer.lines) {
        const item = await this.describe(line);
        if (item) items.push(item);
      }
      result.push({
        periodOfferId: offer.id,
        producer: { id: producer.id, name: producer.name, photoUrl: producer.photoUrl },
        items,
        paymentOptions: offer.paymentOptions.map((o) =>
          o.schedule === 'MONTHLY'
            ? { ...o, instalmentsByFirstDelivery: Object.fromEntries(period.deliveryDates.map((d) => [d.id, instalmentCount(o, d.date, period.dates.end)])) }
            : o,
        ),
      });
    }
    result.sort((a, b) => a.producer.name.localeCompare(b.producer.name, 'pt'));
    return { period, offers: result };
  }

  // AMAP management (payments screen): every subscription of a period, or one of them (404 if not in the period).
  async inPeriod(periodId: string): Promise<Subscription[]> {
    if (!(await this.periods.findPeriod(periodId))) throw notFound('Subscription period');
    return this.subscriptions.listByPeriod(periodId);
  }
  async producerName(producerId: string): Promise<string> {
    return (await this.catalogue.findProducer(producerId))?.name ?? '';
  }
  async ofPeriod(periodId: string, id: string): Promise<Subscription> {
    const s = await this.subscriptions.find(id);
    if (!s || s.periodId !== periodId) throw notFound('Subscription');
    return s;
  }

  // AC6: the signed-in co-producer's own subscriptions in a period.
  async mine(personId: string, periodId: string): Promise<Subscription[]> {
    const period = await this.requirePeriod(periodId);
    const coProducer = await this.coProducers.findMembership(personId, period.amapId); // T7: also after leaving
    if (!coProducer) throw notACoProducer();
    return (await this.subscriptions.listByPeriod(period.id)).filter((s) => s.coProducer.id === coProducer.id);
  }

  // AC2 to AC5: subscribe to one producer's offer of an open period.
  async subscribe(personId: string, periodId: string, input: SubscriptionInput): Promise<Subscription> {
    const period = await this.requirePeriod(periodId);
    const coProducer = await this.coProducers.findCoProducer(personId, period.amapId);
    if (!coProducer) throw notACoProducer();
    if (period.status !== 'OPEN') throw periodNotOpen();
    this.requireBeforeDeadline(period);
    const offer = await this.requireOffer(period, input.periodOfferId);
    const content = await this.withPrices(this.parseContent(period, offer, input));
    return this.subscriptions.add({
      id: randomUUID(),
      periodId: period.id,
      periodOfferId: offer.id,
      producerId: offer.producerId,
      coProducer,
      ...content,
      createdAt: new Date(),
    });
  }

  // AC7: the co-producer changes the lines or the payment option until the subscription's first delivery; once
  // something is paid, the new total cannot be less than that (review D1).
  async change(personId: string, id: string, input: SubscriptionInput): Promise<Subscription> {
    const { current, period } = await this.requireOwnAsMember(personId, id);
    if (input.periodOfferId !== undefined && input.periodOfferId !== current.periodOfferId) {
      throw invalid('INVALID_FIELD', 'periodOfferId cannot be changed: subscribe to the other offer instead');
    }
    if (period.status !== 'OPEN') throw periodNotOpen();
    this.requireBeforeDeadline(period);
    this.requireNotStarted(period, current);
    const offer = await this.requireOffer(period, current.periodOfferId);
    const changed = { ...current, ...(await this.withPrices(this.parseContent(period, offer, input), current.lines)) };
    const paid = await this.paidOrPending(current.id);
    if (paid > 0 && (await this.priced(changed)).total.cents < paid) throw belowPaid(paid);
    return this.subscriptions.update(changed);
  }

  // AC7: the co-producer cancels a subscription until its first delivery.
  async cancel(personId: string, id: string): Promise<void> {
    const { current, period } = await this.requireOwnAsMember(personId, id);
    this.requireBeforeDeadline(period);
    this.requireNotStarted(period, current);
    if ((await this.paidOrPending(current.id)) > 0) throw alreadyPaid();
    await this.subscriptions.delete(current.id);
  }

  // The value of a subscription at its agreed prices, for the screen.
  async priced(s: Subscription) {
    const lines = [];
    let total = 0;
    for (const l of s.lines) {
      const value = Math.round(l.subscribedQuantity * l.referencePrice.cents);
      total += value;
      lines.push({ ...l, value: { cents: value, currency: 'EUR' as const } });
    }
    return { ...s, lines, total: { cents: total, currency: 'EUR' as const } };
  }

  private async offersOfPeriod(period: SubscriptionPeriod): Promise<PeriodOffer[]> {
    const result: PeriodOffer[] = [];
    for (const producer of await this.catalogue.listProducers()) {
      const supply = await this.supplies.find(producer.id, period.amapId);
      if (!isActiveSupply(supply)) continue; // P6: only the farms that supply this AMAP
      const offer = await this.offers.findByProducerAndPeriod(producer.id, period.id);
      if (offer) result.push(offer);
    }
    return result;
  }

  private async describe(line: PeriodOfferLine): Promise<OfferItem | undefined> {
    if (line.offerKind === 'composite') {
      const b = await this.catalogue.findBasket(line.offerId);
      if (!b) return undefined;
      return { offerKind: 'composite', offerId: b.id, name: b.name, description: b.description, photoUrl: b.photoUrl, packaging: null, referencePrice: b.referencePrice, deliveryDateIds: line.deliveryDateIds };
    }
    const o = await this.catalogue.findSimpleOffer(line.offerId);
    const p = o && (await this.catalogue.findProduct(o.productId));
    if (!o || !p) return undefined;
    // The screen writes the packaging in the reader's language (e.g. "2 kg", "1 dúzia").
    return { offerKind: 'simple', offerId: o.id, name: p.name, description: p.description, photoUrl: p.photoUrl, packaging: o.packaging, referencePrice: o.referencePrice, deliveryDateIds: line.deliveryDateIds };
  }

  // An offer already in the subscription keeps its agreed price, also on dates added later; a new one gets today's.
  private async withPrices(content: { paymentOptionId: string; lines: Omit<SubscriptionLine, 'referencePrice'>[] }, agreed: SubscriptionLine[] = []) {
    const lines: SubscriptionLine[] = [];
    for (const l of content.lines) {
      const before = agreed.find((a) => a.offerKind === l.offerKind && a.offerId === l.offerId);
      lines.push({ ...l, referencePrice: before?.referencePrice ?? (await this.priceOf(l.offerKind, l.offerId)) });
    }
    return { ...content, lines };
  }

  private async priceOf(kind: OfferKind, id: string): Promise<Money> {
    const item = kind === 'composite' ? await this.catalogue.findBasket(id) : await this.catalogue.findSimpleOffer(id);
    return item?.referencePrice ?? { cents: 0, currency: 'EUR' };
  }

  private async requirePeriod(periodId: unknown): Promise<SubscriptionPeriod> {
    if (typeof periodId !== 'string' || periodId.trim() === '') throw notFound('Subscription period');
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    return period;
  }

  private async requireOffer(period: SubscriptionPeriod, periodOfferId: unknown): Promise<PeriodOffer> {
    if (typeof periodOfferId !== 'string' || periodOfferId.trim() === '') {
      throw invalid('INVALID_FIELD', 'periodOfferId is required');
    }
    const offer = await this.offers.find(periodOfferId);
    if (!offer || offer.periodId !== period.id) throw notFound('Period offer');
    const supply = await this.supplies.find(offer.producerId, period.amapId);
    if (!isActiveSupply(supply)) throw notFound('Period offer'); // P6: a farm that stopped supplying the AMAP
    return offer;
  }

  private async requireOwn(personId: string, id: string) {
    const current = await this.subscriptions.find(id);
    if (!current) throw notFound('Subscription');
    const period = await this.requirePeriod(current.periodId);
    const coProducer = await this.coProducers.findMembership(personId, period.amapId);
    if (!coProducer || coProducer.id !== current.coProducer.id) throw notFound('Subscription');
    return { current, period, left: coProducer.left };
  }

  // T7 review: changing anything needs the person to still be in the AMAP.
  private async requireOwnAsMember(personId: string, id: string) {
    const own = await this.requireOwn(personId, id);
    if (own.left) throw new DomainError(409, 'LEFT_AMAP', 'you left this AMAP: you can see and pay, not change');
    return own;
  }

  async ownAsMember(personId: string, id: string): Promise<Subscription> {
    return (await this.requireOwnAsMember(personId, id)).current;
  }

  // FR-17 (Bruno, 10/12): after the period's subscription deadline nobody subscribes, changes or cancels, so the
  // producers can plan the harvest. A change after it is for the AMAP management (FR-20, not built: phase 3).
  private requireBeforeDeadline(period: SubscriptionPeriod) {
    if (period.subscriptionDeadline && period.subscriptionDeadline.compareTo(this.today()) < 0) {
      throw new DomainError(409, 'SUBSCRIPTIONS_CLOSED', `subscriptions closed on ${period.subscriptionDeadline.toDisplay()}`);
    }
  }

  private requireNotStarted(period: SubscriptionPeriod, s: Subscription) {
    const first = this.firstDelivery(period, s.lines);
    if (first && first.compareTo(this.today()) <= 0) throw locked();
  }

  private firstDelivery(period: SubscriptionPeriod, lines: SubscriptionLine[]): CalendarDate | undefined {
    const dates = lines.map((l) => period.deliveryDates.find((d) => d.id === l.deliveryDateId)?.date).filter((d) => d !== undefined);
    return dates.sort((a, b) => a.compareTo(b))[0];
  }

  // AC3 (lines of this offer, its dates, quantities from 1, nothing repeated, no past dates) and AC4 (payment option).
  private parseContent(period: SubscriptionPeriod, offer: PeriodOffer, input: SubscriptionInput) {
    const option = offer.paymentOptions.find((o) => o.id === input.paymentOptionId);
    if (!option) throw invalid('INVALID_PAYMENT_OPTION', 'paymentOptionId must be one of the payment options of this offer');
    const raw = input.lines;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw invalid('EMPTY_SUBSCRIPTION', 'a subscription needs at least one product on one delivery date');
    }
    const byDate = new Map(period.deliveryDates.map((d) => [d.id, d.date]));
    const today = this.today();
    const seen = new Set<string>();
    const lines = raw.map((item, i) => {
      const where = `lines[${i}]`;
      const { offerKind, offerId, deliveryDateId, quantity } = (item ?? {}) as Record<string, unknown>;
      const offerLine = offer.lines.find((l) => l.offerKind === offerKind && l.offerId === offerId);
      if (!offerLine) throw invalid('NOT_IN_OFFER', `${where} is not a product of this offer`);
      if (typeof deliveryDateId !== 'string' || !offerLine.deliveryDateIds.includes(deliveryDateId)) {
        throw invalid('DATE_NOT_OFFERED', `${where}.deliveryDateId is not a date on which the producer offers this product`);
      }
      if (byDate.get(deliveryDateId)!.compareTo(today) <= 0) {
        throw invalid('DATE_PASSED', `${where}.deliveryDateId is today or already passed`);
      }
      if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
        throw invalid('INVALID_QUANTITY', `${where}.quantity must be a whole number from 1`);
      }
      const key = `${offerKind}:${offerId}:${deliveryDateId}`;
      if (seen.has(key)) throw invalid('DUPLICATE_LINE', `${where} repeats a product on the same date`);
      seen.add(key);
      return { offerKind: offerKind as OfferKind, offerId: offerId as string, deliveryDateId, subscribedQuantity: quantity, deliveredQuantity: null };
    });
    lines.sort((a, b) => byDate.get(a.deliveryDateId)!.compareTo(byDate.get(b.deliveryDateId)!));
    return { paymentOptionId: option.id, lines };
  }
}

// US5 and US7 read the subscriptions through their port (domain/accountStatement.ts), now from US4. Prices are the
// ones agreed in each subscription. Payments: those confirmed through Stripe (phase 2).
export class RecordedSubscriptionSource implements SubscriptionSource {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly payments?: { listBySubscription(id: string): Promise<{ amount: Money; status: 'PAID' | 'PENDING' }[]> },
  ) {}

  async listSubscriptions(periodId: string): Promise<SubscriptionForAccounts[]> {
    const result: SubscriptionForAccounts[] = [];
    for (const s of await this.subscriptions.listByPeriod(periodId)) {
      const producer = await this.catalogue.findProducer(s.producerId);
      const lines = [];
      for (const l of s.lines) {
        lines.push({
          deliveryDateId: l.deliveryDateId,
          subscribedQuantity: l.subscribedQuantity,
          deliveredQuantity: l.deliveredQuantity,
          referencePrice: l.referencePrice,
        });
      }
      result.push({
        id: s.id,
        periodId: s.periodId,
        coProducer: s.coProducer,
        producer: { id: s.producerId, name: producer?.name ?? '' },
        lines,
        payments: this.payments ? (await this.payments.listBySubscription(s.id)).filter((p) => p.status === 'PAID').map((p) => ({ amount: p.amount })) : [],
      });
    }
    return result;
  }
}

export const subscriptionToJson = (s: Awaited<ReturnType<SubscriptionService['priced']>>) => ({
  id: s.id,
  periodId: s.periodId,
  periodOfferId: s.periodOfferId,
  producerId: s.producerId,
  coProducer: s.coProducer,
  paymentOptionId: s.paymentOptionId,
  lines: s.lines,
  total: s.total,
  createdAt: s.createdAt.toISOString(),
});
