import { randomUUID } from 'node:crypto';
import { type CalendarDate, monthlyInstalmentsBy } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { DomainError, invalid, notFound } from './errors.js';
import type { SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { isActiveSupply, type SupplyRepository } from './supply.js';

// US3: "As a Producer I want to create the offer of products in the subscription period defined by the AMAP
// management (...): choose the dates on which I deliver, choose from my catalogue which products I deliver and on
// which dates, and define the forms of payment and their splitting (full or in instalments)."
// Names follow the domain model (D7, D8, D14): PeriodOffer, PeriodOfferLine, PaymentOption.

// What one producer offers in one subscription period (domain model D7).
export interface PeriodOffer {
  id: string;
  producerId: string;
  periodId: string;
  lines: PeriodOfferLine[];
  paymentOptions: PaymentOption[];
}

// One line = one offer from the producer's catalogue (a SimpleOffer or a Basket) on some of the period's
// delivery dates. `offerKind` tells which of the two `offerId` is (same idea as `Offer.kind` in US1).
export const OFFER_KINDS = ['simple', 'composite'] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

export interface PeriodOfferLine {
  offerKind: OfferKind;
  offerId: string;
  deliveryDateIds: string[]; // delivery dates of the period, ordered by date
}

// How the co-producer can pay this producer (domain model D14). Q2 (answered by the brief, 05/12): each producer
// defines its own options, "in full or in instalments". Decided by Bruno on 09/12 (assumption A3 changed): the
// producer says WHEN the co-producer pays, not with what. The means of payment (MB Way, card...) belongs to the
// platform: the client accepted on 10/11 that payments go through a payment provider. The three schedules come from
// the interviews: Quinta da Serrinha wants to be paid before (06/10), BioGoods is paid monthly (29/09), and paying
// for what was delivered was mentioned (06/10).
export const PAYMENT_SCHEDULES = ['UPFRONT', 'MONTHLY', 'PER_DELIVERY'] as const;
export type PaymentSchedule = (typeof PAYMENT_SCHEDULES)[number];
export interface PaymentOption {
  id: string;
  schedule: PaymentSchedule; // UPFRONT: in full before the first delivery; MONTHLY: in instalments; PER_DELIVERY: at each delivery
  instalments: number; // MONTHLY: how many (2 or more); UPFRONT and PER_DELIVERY: always 1
}

const MAX_INSTALMENTS = 2_147_483_647; // database column INTEGER

// How many payments an option really has for a subscription whose first delivery is `firstDelivery` (US4, D18): no
// instalment is due after the period's end, so a late start gives fewer, larger instalments (at least one). The payment
// plan (US4) and the order form (through the offers answer, review D5) both use this one rule.
export function instalmentCount(option: PaymentOption, firstDelivery: CalendarDate, periodEnd: CalendarDate): number {
  if (option.schedule !== 'MONTHLY') return 1;
  return Math.max(1, Math.min(option.instalments, monthlyInstalmentsBy(firstDelivery, periodEnd)));
}

// Storage port: the service does not know whether data lives in PostgreSQL or in memory (tests).
export interface PeriodOfferRepository {
  // Fails with OFFER_ALREADY_EXISTS (409) if the producer already has an offer in that period (AC4).
  add(offer: PeriodOffer): Promise<PeriodOffer>;
  // Replaces the lines and the payment options of an existing offer.
  update(offer: PeriodOffer): Promise<PeriodOffer>;
  find(id: string): Promise<PeriodOffer | undefined>;
  findByProducerAndPeriod(producerId: string, periodId: string): Promise<PeriodOffer | undefined>;
  list(producerId: string, periodId?: string): Promise<PeriodOffer[]>;
}

export interface PeriodOfferInput {
  periodId?: unknown;
  lines?: unknown;
  paymentOptions?: unknown;
}

export const offerAlreadyExists = () =>
  new DomainError(409, 'OFFER_ALREADY_EXISTS', 'this producer already has an offer in this subscription period');
// Proposal P6 (09/12, code review of US3 "defer"): only a producer that actively supplies the period's AMAP can
// offer in it. 403 because it is a rule about who may act; the login itself waits for T6.
const notAnAmapSupplier = () =>
  new DomainError(403, 'NOT_AN_AMAP_SUPPLIER', "this producer does not actively supply the subscription period's AMAP");
const offerHasSubscriptions = () =>
  new DomainError(409, 'OFFER_HAS_SUBSCRIPTIONS', 'co-producers already subscribed to this offer, so it can no longer be changed');
const periodNotOpen = () =>
  new DomainError(409, 'PERIOD_NOT_OPEN', 'offers can only be created or changed while the subscription period is open');

export class PeriodOfferService {
  constructor(
    private readonly offers: PeriodOfferRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
    private readonly supplies: SupplyRepository,
    // US4: whether co-producers already subscribed to an offer (then it can no longer be changed, A5).
    private readonly subscribed: (periodOfferId: string) => Promise<boolean> = async () => false,
  ) {}

  // AC1 to AC5: a producer creates its offer for an open period.
  async create(producerId: string, input: PeriodOfferInput): Promise<PeriodOffer> {
    await this.requireProducer(producerId);
    const period = await this.requirePeriod(input.periodId);
    await this.requireActiveSupplier(producerId, period); // P6
    if (period.status !== 'OPEN') throw periodNotOpen(); // AC6
    if (await this.offers.findByProducerAndPeriod(producerId, period.id)) throw offerAlreadyExists(); // AC4
    const { lines, paymentOptions } = await this.parseContent(producerId, period, input);
    return this.offers.add({ id: randomUUID(), producerId, periodId: period.id, lines, paymentOptions });
  }

  // AC7: while the period is open the producer can change what it offers (the lines and the payment options).
  // ASSUMPTION A5, decided with US4 (Bruno, 10/12): once a co-producer has subscribed, the offer is what they
  // committed to, so it can no longer be changed (409 OFFER_HAS_SUBSCRIPTIONS).
  async update(producerId: string, id: string, input: PeriodOfferInput): Promise<PeriodOffer> {
    await this.requireProducer(producerId);
    const current = await this.offers.find(id);
    if (!current || current.producerId !== producerId) throw notFound('Period offer');
    if (input.periodId !== undefined && input.periodId !== current.periodId) {
      throw invalid('INVALID_FIELD', 'periodId cannot be changed: create a new offer for the other period');
    }
    const period = await this.requirePeriod(current.periodId);
    await this.requireActiveSupplier(producerId, period); // P6: a farm that stopped supplying cannot change it either
    if (period.status !== 'OPEN') throw periodNotOpen();
    if (await this.subscribed(current.id)) throw offerHasSubscriptions();
    const { lines, paymentOptions } = await this.parseContent(producerId, period, input);
    return this.offers.update({ ...current, lines, paymentOptions });
  }

  // Whether co-producers already subscribed: the screen then shows the offer read-only instead of failing on save.
  async isLocked(offerId: string): Promise<boolean> {
    return this.subscribed(offerId);
  }

  async get(producerId: string, id: string): Promise<PeriodOffer> {
    await this.requireProducer(producerId);
    const offer = await this.offers.find(id);
    if (!offer || offer.producerId !== producerId) throw notFound('Period offer');
    return offer;
  }

  // AC8: the producer's own offers, optionally those of one period.
  async list(producerId: string, periodId?: unknown): Promise<PeriodOffer[]> {
    await this.requireProducer(producerId);
    if (periodId !== undefined) await this.requirePeriod(periodId);
    return this.offers.list(producerId, periodId as string | undefined);
  }

  private async requireProducer(producerId: string) {
    if (!(await this.catalogue.findProducer(producerId))) throw notFound('Producer');
  }

  private async requireActiveSupplier(producerId: string, period: SubscriptionPeriod) {
    const supply = await this.supplies.find(producerId, period.amapId);
    if (!isActiveSupply(supply)) throw notAnAmapSupplier();
  }

  private async requirePeriod(periodId: unknown): Promise<SubscriptionPeriod> {
    if (typeof periodId !== 'string' || periodId.trim() === '') throw invalid('INVALID_FIELD', 'periodId is required');
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    return period;
  }

  private async parseContent(producerId: string, period: SubscriptionPeriod, input: PeriodOfferInput) {
    return {
      lines: await this.parseLines(producerId, period, input.lines),
      paymentOptions: this.parsePaymentOptions(input.paymentOptions, period),
    };
  }

  // AC1 (dates of this period), AC2 (own catalogue), AC5 (nothing foreign, nothing repeated).
  private async parseLines(producerId: string, period: SubscriptionPeriod, raw: unknown): Promise<PeriodOfferLine[]> {
    if (!Array.isArray(raw) || raw.length === 0) {
      throw invalid('EMPTY_OFFER', 'an offer needs at least one line (a catalogue item and its delivery dates)');
    }
    const byId = new Map(period.deliveryDates.map((d) => [d.id, d]));
    const seen = new Set<string>();
    const lines: PeriodOfferLine[] = [];
    for (const [i, item] of raw.entries()) {
      const where = `lines[${i}]`;
      const offerKind = (item as { offerKind?: unknown })?.offerKind;
      const offerId = (item as { offerId?: unknown })?.offerId;
      if (typeof offerKind !== 'string' || !(OFFER_KINDS as readonly string[]).includes(offerKind)) {
        throw invalid('INVALID_FIELD', `${where}.offerKind must be one of ${OFFER_KINDS.join(', ')}`);
      }
      if (typeof offerId !== 'string' || offerId.trim() === '') throw invalid('INVALID_FIELD', `${where}.offerId is required`);
      const key = `${offerKind}:${offerId}`;
      if (seen.has(key)) throw invalid('DUPLICATE_LINE', `${where} repeats an offer already in this offer`);
      seen.add(key);
      const owner =
        offerKind === 'simple'
          ? (await this.catalogue.findSimpleOffer(offerId))?.producerId
          : (await this.catalogue.findBasket(offerId))?.producerId;
      if (owner !== producerId) throw invalid('UNKNOWN_OFFER', `${where}.offerId is not an offer of this producer`);

      const ids = (item as { deliveryDateIds?: unknown })?.deliveryDateIds;
      if (!Array.isArray(ids) || ids.length === 0) {
        throw invalid('NO_DELIVERY_DATES', `${where} needs at least one delivery date`);
      }
      const chosen = new Set<string>();
      for (const id of ids) {
        if (typeof id !== 'string' || !byId.has(id)) {
          throw invalid('DATE_NOT_IN_PERIOD', `${where}.deliveryDateIds has a date that is not a delivery date of this period`);
        }
        if (chosen.has(id)) throw invalid('DUPLICATE_DATE', `${where}.deliveryDateIds repeats a delivery date`);
        chosen.add(id);
      }
      const ordered = [...chosen].sort((a, b) => byId.get(a)!.date.compareTo(byId.get(b)!.date));
      lines.push({ offerKind: offerKind as OfferKind, offerId, deliveryDateIds: ordered });
    }
    return lines;
  }

  // AC3: at least one payment option; each with a schedule, and the number of instalments when paid monthly.
  // D18 (Bruno, 10/12): a period is paid within the period. The first instalment is due by the period's first
  // delivery and the others on the same day of each following month, so the last one must fall by the period's end
  // (e.g. 01/12 to 28/02 with a delivery on 01/12: at most 3).
  private parsePaymentOptions(raw: unknown, period: SubscriptionPeriod): PaymentOption[] {
    if (!Array.isArray(raw) || raw.length === 0) {
      throw invalid('NO_PAYMENT_OPTION', 'an offer needs at least one payment option');
    }
    const seen = new Set<string>();
    return raw.map((item, i) => {
      const where = `paymentOptions[${i}]`;
      const schedule = (item as { schedule?: unknown })?.schedule;
      if (!PAYMENT_SCHEDULES.includes(schedule as PaymentSchedule)) {
        throw invalid('INVALID_SCHEDULE', `${where}.schedule must be one of ${PAYMENT_SCHEDULES.join(', ')}`);
      }
      const raw = (item as { instalments?: unknown })?.instalments;
      let instalments = 1;
      if (schedule === 'MONTHLY') {
        if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 2 || raw > MAX_INSTALMENTS) {
          throw invalid('INVALID_INSTALMENTS', `${where}.instalments must be a whole number from 2 when paid monthly`);
        }
        const first = period.deliveryDates[0]?.date;
        const fit = first ? monthlyInstalmentsBy(first, period.dates.end) : 0;
        if (raw > fit) {
          throw invalid('INSTALMENTS_AFTER_PERIOD', `${where}.instalments: at most ${fit} monthly instalments fit in this period (the last one must be due by ${period.dates.end.toDisplay()})`);
        }
        instalments = raw;
      } else if (raw !== undefined && raw !== 1) {
        throw invalid('INVALID_INSTALMENTS', `${where}.instalments is 1 when paid ${schedule === 'UPFRONT' ? 'upfront' : 'at each delivery'}`);
      }
      const key = `${schedule}|${instalments}`;
      if (seen.has(key)) throw invalid('DUPLICATE_PAYMENT_OPTION', `${where} repeats a payment option already in this offer`);
      seen.add(key);
      return { id: randomUUID(), schedule: schedule as PaymentSchedule, instalments };
    });
  }
}
