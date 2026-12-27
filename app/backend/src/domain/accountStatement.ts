import { randomUUID } from 'node:crypto';
import { CalendarDate } from './calendarDate.js';
import { DomainError, invalid, notFound } from './errors.js';
import { todayInPortugal } from './subscription.js';
import type { PaymentMethod } from './subscriptionPayment.js';
import type { SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Money } from './types.js';

// US5: "As an AMAP Manager I want to trigger the calculation of the amounts to be paid by the Co-producers and of
// the amounts to be received by the Producers, taking into account the subscriptions and the payments made. The
// calculation must consider the balances carried over from previous periods." (brief, section 1.3, item 5)
// Story file: _bmad-output/implementation-artifacts/us5-amounts-and-balances.md
// Names follow the domain model (docs/tp2/diagrams/domainModel/DomainModelTP2EN.md, D9, D10, D13, D15).

// ---- What US5 reads from US4 ------------------------------------------------------------------------------
// Subscription, SubscriptionLine and Payment belong to US4 (Jakub), which is not in main yet. These interfaces
// hold only the fields the calculation needs (assumption A1 in the story file); when US4 is merged, an adapter
// maps its classes to them, and the calculation below does not change.

// Money is the US1 domain type (euro cents, integers). In a balance the cents may be 0 or negative (a credit).
export type { Money };

// Who a statement belongs to: a CoProducer (what they pay) or a Producer (what it receives) (D13).
// Sprint 2 (account aggregation, brief v2): also the AMAP itself, whose statement is its own account as
// intermediary (collected from co-producers, paid to producers, money held). Proposal to extend D13 (story file
// us5-account-aggregation.md); the domain model is Bruno's.
export const HOLDER_KINDS = ['CO_PRODUCER', 'PRODUCER', 'AMAP'] as const;
export type HolderKind = (typeof HOLDER_KINDS)[number];
export interface Holder {
  kind: HolderKind;
  id: string;
  name: string;
}

// One offer on one delivery date. Price = the catalogue reference price of the SimpleOffer or Basket (plan 2.1).
export interface SubscriptionLine {
  deliveryDateId: string;
  subscribedQuantity: number; // how many units of the offer (e.g. 2 boxes of 500 g)
  deliveredQuantity: number | null; // US6; never used for amounts (Q3: risk sharing)
  referencePrice: Money;
}

export interface Payment {
  amount: Money; // > 0
}

// A Subscription is to one producer's PeriodOffer (D15), so its payments go to that producer.
export interface Subscription {
  id: string;
  periodId: string;
  coProducer: { id: string; name: string };
  producer: { id: string; name: string };
  lines: SubscriptionLine[];
  payments: Payment[];
}

// Port to US4's data: the subscriptions (with lines and payments) made in one period.
export interface SubscriptionSource {
  listSubscriptions(periodId: string): Promise<Subscription[]>;
}

// ---- AccountStatement (US5) --------------------------------------------------------------------------------
// One per CoProducer or Producer and SubscriptionPeriod (D10, D13).
//   CoProducer: periodAmount = value subscribed, payments = paid, balance = what is still to pay.
//   Producer:   periodAmount = value subscribed from it, payments = received, balance = what is still to receive.
// balance = previousBalance + periodAmount − payments. A negative balance is a credit (paid more than due).
export interface AccountStatement {
  id: string;
  periodId: string;
  holder: Holder;
  previousBalance: Money; // balance of the same holder in the previous calculated period (0 if none)
  periodAmount: Money;
  payments: Money;
  balance: Money;
}

// The result of one calculation of one period; a new calculation replaces the previous one (AC9).
export interface PeriodCalculation {
  periodId: string;
  calculatedAt: Date;
  statements: AccountStatement[];
  paymentCounts: PaymentCounts; // Sprint 2, AC14
}

// ---- Account aggregation (Sprint 2, brief v2: "a AMAP funciona como intermediário") --------------------------
// Story file: _bmad-output/implementation-artifacts/us5-account-aggregation.md
// A co-producer pays the AMAP once for the whole period, and the AMAP pays each producer once (AC10–AC12).
// Provisional (Q-US5-1, no answer from the client yet): the AMAP receives and pays in its own account; the system
// only calculates and records (NFR-19, NFR-20 unchanged). Provisional (Q-US5-2): each AMAP chooses by using it or
// not; payments recorded on a subscription in Sprint 1 (US4) keep counting (AC15).

// The means of a payment recorded by the AMAP management (the same as for a payment recorded in US4, D16).
export const AMAP_PAYMENT_METHODS = ['CASH', 'MB_WAY', 'BANK_TRANSFER'] as const satisfies readonly PaymentMethod[];
export type AMAPPaymentMethod = (typeof AMAP_PAYMENT_METHODS)[number];

// AMAPPayment (proposal for the domain model): holder CO_PRODUCER = the co-producer paid the AMAP;
// holder PRODUCER = the AMAP paid the producer. Not the Payment of a Subscription (D16): it is for the period.
export interface AMAPPayment {
  id: string;
  periodId: string;
  holder: Holder & { kind: 'CO_PRODUCER' | 'PRODUCER' };
  amount: Money; // > 0
  method: AMAPPaymentMethod;
  paidAt: Date;
}

export interface AMAPPaymentRepository {
  add(p: AMAPPayment): Promise<AMAPPayment>;
  listByPeriod(periodId: string): Promise<AMAPPayment[]>; // oldest first
}

// AC14: how many payments the period needs. Without aggregation, one per co-producer and producer they subscribed
// to (C × P at most); with it, one per co-producer to the AMAP and one from the AMAP per producer (C + P).
export interface PaymentCounts {
  withAggregation: number;
  withoutAggregation: number;
}

// Storage port: memory in the tests, PostgreSQL in production (Sprint 2, backlog B-07).
export interface AccountStatementRepository {
  saveCalculation(c: PeriodCalculation): Promise<PeriodCalculation>; // replaces the period's statements
  findCalculation(periodId: string): Promise<PeriodCalculation | undefined>;
}

const eur = (cents: number): Money => ({ cents, currency: 'EUR' });

// ---- Pure functions (no storage, easy to test) -------------------------------------------------------------

// AC2: subscribed value of a line = subscribed quantity × reference price, rounded to the cent.
// The delivered quantity is ignored on purpose (AC5, Q3).
export function lineValue(line: SubscriptionLine): Money {
  const q = line.subscribedQuantity;
  if (typeof q !== 'number' || !Number.isFinite(q) || q <= 0) {
    throw invalid('INVALID_SUBSCRIPTION', 'a subscribed quantity must be greater than 0');
  }
  if (!Number.isInteger(line.referencePrice.cents) || line.referencePrice.cents <= 0 || line.referencePrice.currency !== 'EUR') {
    throw invalid('INVALID_SUBSCRIPTION', 'a reference price must be a positive number of euro cents');
  }
  return eur(Math.round(q * line.referencePrice.cents));
}

export function subscriptionValue(s: Subscription): Money {
  return eur(s.lines.reduce((sum, line) => sum + lineValue(line).cents, 0));
}

export function paidAmount(s: Subscription): Money {
  return eur(
    s.payments.reduce((sum, p) => {
      if (!Number.isInteger(p.amount.cents) || p.amount.cents <= 0 || p.amount.currency !== 'EUR') {
        throw invalid('INVALID_PAYMENT', 'a payment must be a positive number of euro cents');
      }
      return sum + p.amount.cents;
    }, 0),
  );
}

// AC1–AC6: the statements of one period, from its subscriptions and the previous period's balances.
// Every holder with a subscription in the period, or with a non-zero balance to carry over, gets a statement.
// Sprint 2 (AC10–AC13, AC15): with `aggregation`, the payments through the AMAP are added too, and the AMAP gets
// its own statement: periodAmount = collected from co-producers, payments = paid to producers, balance = money it
// holds (carried to the next period like any other balance). Payments on subscriptions still count (AC15).
export function calculateStatements(
  periodId: string,
  subscriptions: Subscription[],
  previous: AccountStatement[],
  aggregation?: { amap: { id: string; name: string }; payments: AMAPPayment[] },
): Omit<AccountStatement, 'id'>[] {
  const totals = new Map<string, { holder: Holder; previousBalance: number; periodAmount: number; payments: number }>();
  const key = (kind: HolderKind, id: string) => `${kind}:${id}`;
  const entry = (holder: Holder) => {
    const k = key(holder.kind, holder.id);
    if (!totals.has(k)) totals.set(k, { holder, previousBalance: 0, periodAmount: 0, payments: 0 });
    return totals.get(k)!;
  };

  for (const s of previous) {
    if (s.balance.cents !== 0) entry(s.holder).previousBalance = s.balance.cents;
  }
  for (const s of subscriptions) {
    const value = subscriptionValue(s).cents;
    const paid = paidAmount(s).cents;
    for (const holder of [
      { kind: 'CO_PRODUCER' as const, ...s.coProducer },
      { kind: 'PRODUCER' as const, ...s.producer },
    ]) {
      const e = entry(holder);
      e.holder = holder; // the current name wins over the one in the previous period's statement
      e.periodAmount += value;
      e.payments += paid;
    }
  }
  if (aggregation) {
    const amap = entry({ kind: 'AMAP', ...aggregation.amap });
    amap.holder = { kind: 'AMAP', ...aggregation.amap };
    for (const p of aggregation.payments) {
      if (!Number.isInteger(p.amount.cents) || p.amount.cents <= 0 || p.amount.currency !== 'EUR') {
        throw invalid('INVALID_PAYMENT', 'a payment must be a positive number of euro cents');
      }
      entry(p.holder).payments += p.amount.cents; // paid by the co-producer, or received by the producer
      if (p.holder.kind === 'CO_PRODUCER') amap.periodAmount += p.amount.cents; // collected by the AMAP
      else amap.payments += p.amount.cents; // paid by the AMAP
    }
  }

  return [...totals.values()]
    .map((e) => ({
      periodId,
      holder: e.holder,
      previousBalance: eur(e.previousBalance),
      periodAmount: eur(e.periodAmount),
      payments: eur(e.payments),
      balance: eur(e.previousBalance + e.periodAmount - e.payments),
    }))
    .sort(
      (a, b) =>
        a.holder.kind.localeCompare(b.holder.kind) ||
        a.holder.name.localeCompare(b.holder.name) ||
        a.holder.id.localeCompare(b.holder.id),
    );
}

// AC14: the payments the period needs with and without aggregation, counted from the subscriptions with a value.
// A co-producer or producer with no subscription in the period but a balance carried over (Sprint 1 AC4) still
// needs a payment; `statements` (the period's, when given) adds them. With aggregation each one is one payment (to
// or from the AMAP). Without it a balance is not split by producer, so the count adds the least number of direct
// payments that settles them: the larger of the two groups (one co-producer may pay one producer).
export function paymentCounts(subscriptions: Subscription[], statements: Omit<AccountStatement, 'id'>[] = []): PaymentCounts {
  const pairs = new Set<string>();
  const coProducers = new Set<string>();
  const producers = new Set<string>();
  for (const s of subscriptions) {
    if (subscriptionValue(s).cents <= 0) continue;
    pairs.add(JSON.stringify([s.coProducer.id, s.producer.id]));
    coProducers.add(s.coProducer.id);
    producers.add(s.producer.id);
  }
  const subscribed = new Set(subscriptions.flatMap((s) => [`CO_PRODUCER:${s.coProducer.id}`, `PRODUCER:${s.producer.id}`]));
  const carriedOnly = (kind: HolderKind) =>
    statements.filter((s) => s.holder.kind === kind && s.previousBalance.cents !== 0 && !subscribed.has(`${kind}:${s.holder.id}`)).length;
  const [cp, p] = [carriedOnly('CO_PRODUCER'), carriedOnly('PRODUCER')];
  return { withAggregation: coProducers.size + producers.size + cp + p, withoutAggregation: pairs.size + Math.max(cp, p) };
}

// Largest amount accepted for one payment through the AMAP (1 000 000,00 €): keeps the sums inside a PostgreSQL
// integer column.
const MAX_PAYMENT_CENTS = 100_000_000;

// ---- Service (what the REST routes call) -------------------------------------------------------------------

const conflict = (code: string, message: string) => new DomainError(409, code, message);

export interface CalculationResult {
  calculation: PeriodCalculation;
  created: boolean; // true on the first calculation of the period (201), false when it replaced one (200)
}

export class AccountStatementService {
  constructor(
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod' | 'listPeriods' | 'findAmap'>,
    private readonly subscriptions: SubscriptionSource,
    private readonly statements: AccountStatementRepository,
    // Sprint 2: payments through the AMAP. Optional only so the Sprint 1 tests of other stories build the service as
    // before; createApp and server.ts always pass one.
    private readonly amapPayments?: AMAPPaymentRepository,
    private readonly today: () => CalendarDate = todayInPortugal,
  ) {}

  // AC1: the AMAP Manager triggers the calculation of one period. AC8: 409 when it cannot be calculated.
  // AC9: calculating again replaces the statements (e.g. after new payments), and the later periods that were
  // already calculated are calculated again in order, so every carried balance stays right (assumption A5).
  async calculate(periodId: string): Promise<CalculationResult> {
    const period = await this.period(periodId);
    if (period.status !== 'OPEN') {
      throw conflict('PERIOD_NOT_OPEN', 'only an open period can be calculated (a draft period has no subscriptions)');
    }
    const open = await this.openPeriods(period.amapId);
    const i = open.findIndex((p) => p.id === periodId);
    let previous: AccountStatement[] = [];
    if (i > 0) {
      const calc = await this.statements.findCalculation(open[i - 1].id);
      if (!calc) throw conflict('PREVIOUS_PERIOD_NOT_CALCULATED', 'calculate the previous period first, so its balances can be carried over');
      previous = calc.statements;
    }
    const created = !(await this.statements.findCalculation(periodId));
    const calculation = await this.calculateOne(periodId, previous);

    // Carry the new balances forward through the later periods that already have a calculation.
    let carried = calculation.statements;
    for (const later of open.slice(i + 1)) {
      if (!(await this.statements.findCalculation(later.id))) break;
      carried = (await this.calculateOne(later.id, carried)).statements;
    }
    return { calculation, created };
  }

  // AC7: the statements of one period; null when it was not calculated yet.
  async get(periodId: string): Promise<PeriodCalculation | null> {
    await this.period(periodId);
    return (await this.statements.findCalculation(periodId)) ?? null;
  }

  // AC12: the AMAP management records a payment from a co-producer to the AMAP, or from the AMAP to a producer.
  // It counts in the next calculation (the screen recalculates right after). The holder must have a statement in
  // the period's calculation, so the period must be calculated first (409). The amount is not capped: the manager
  // records what was actually paid (provisional, Q-US5-3); paying more leaves a credit, as in Sprint 1 (AC3).
  async recordPayment(
    periodId: string,
    input: { holder?: unknown; amount?: unknown; method?: unknown; paidOn?: unknown },
  ): Promise<AMAPPayment> {
    await this.period(periodId);
    const h = input.holder as { kind?: unknown; id?: unknown } | undefined;
    if (!h || typeof h !== 'object' || (h.kind !== 'CO_PRODUCER' && h.kind !== 'PRODUCER') || typeof h.id !== 'string') {
      throw invalid('INVALID_HOLDER', 'holder must be { kind: CO_PRODUCER | PRODUCER, id }');
    }
    const cents = (input.amount as { cents?: unknown } | undefined)?.cents;
    const currency = (input.amount as { currency?: unknown } | undefined)?.currency;
    if (
      typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0 || cents > MAX_PAYMENT_CENTS ||
      (currency !== undefined && currency !== 'EUR')
    ) {
      throw invalid('INVALID_AMOUNT', 'amount.cents must be a whole number of euro cents above 0 and up to 1 000 000 EUR');
    }
    const method = input.method;
    if (typeof method !== 'string' || !(AMAP_PAYMENT_METHODS as readonly string[]).includes(method)) {
      throw invalid('INVALID_METHOD', 'method must be CASH, MB_WAY or BANK_TRANSFER');
    }
    const paidOn = input.paidOn === undefined ? this.today() : CalendarDate.parse(input.paidOn, 'paidOn');
    if (paidOn.compareTo(this.today()) > 0) throw invalid('DATE_IN_FUTURE', 'paidOn cannot be after today');
    const calc = await this.statements.findCalculation(periodId);
    if (!calc) throw conflict('PERIOD_NOT_CALCULATED', 'calculate the period first: a payment is recorded for someone in its statements');
    const statement = calc.statements.find((s) => s.holder.kind === h.kind && s.holder.id === h.id);
    if (!statement) throw invalid('HOLDER_NOT_IN_PERIOD', 'this co-producer or producer has no statement in this period');
    if (!this.amapPayments) throw new Error('AccountStatementService needs an AMAPPaymentRepository to record payments');
    return this.amapPayments.add({
      id: randomUUID(),
      periodId,
      holder: { kind: h.kind, id: h.id, name: statement.holder.name },
      amount: eur(cents),
      method: method as AMAPPaymentMethod,
      paidAt: paidOn.toUtcDate(),
    });
  }

  // The payments through the AMAP recorded in a period (oldest first).
  async listPayments(periodId: string): Promise<AMAPPayment[]> {
    await this.period(periodId);
    return (await this.amapPayments?.listByPeriod(periodId)) ?? [];
  }

  private async calculateOne(periodId: string, previous: AccountStatement[]): Promise<PeriodCalculation> {
    const period = await this.period(periodId);
    const amap = await this.periods.findAmap(period.amapId);
    if (!amap) throw notFound('AMAP');
    const subscriptions = await this.subscriptions.listSubscriptions(periodId);
    const lines = calculateStatements(periodId, subscriptions, previous, {
      amap: { id: amap.id, name: amap.name },
      payments: (await this.amapPayments?.listByPeriod(periodId)) ?? [],
    });
    return this.statements.saveCalculation({
      periodId,
      calculatedAt: new Date(),
      statements: lines.map((s) => ({ id: randomUUID(), ...s })),
      paymentCounts: paymentCounts(subscriptions, lines),
    });
  }

  private async period(id: string): Promise<SubscriptionPeriod> {
    const period = await this.periods.findPeriod(id);
    if (!period) throw notFound('Subscription period');
    return period;
  }

  // The OPEN periods of an AMAP in order (start date, then end date, then id, so the order never changes);
  // drafts never carry balances (assumption A3).
  private async openPeriods(amapId: string): Promise<SubscriptionPeriod[]> {
    return (await this.periods.listPeriods(amapId))
      .filter((p) => p.status === 'OPEN')
      .sort(
        (a, b) =>
          a.dates.start.compareTo(b.dates.start) || a.dates.end.compareTo(b.dates.end) || a.id.localeCompare(b.id),
      );
  }
}

// JSON shape in the API: co-producers (to pay) and producers (to receive) in separate lists, money in cents.
// Sprint 2: the AMAP's own account (null before the first calculation) and the payment counts (AC13, AC14).
export function calculationToJson(periodId: string, c: PeriodCalculation | null) {
  const statements = c?.statements ?? [];
  const toJson = (s: AccountStatement) => ({
    id: s.id,
    holder: s.holder,
    previousBalance: s.previousBalance,
    periodAmount: s.periodAmount,
    payments: s.payments,
    balance: s.balance,
  });
  return {
    periodId,
    calculatedAt: c ? c.calculatedAt.toISOString() : null,
    coProducers: statements.filter((s) => s.holder.kind === 'CO_PRODUCER').map(toJson),
    producers: statements.filter((s) => s.holder.kind === 'PRODUCER').map(toJson),
    amap: statements.filter((s) => s.holder.kind === 'AMAP').map(toJson)[0] ?? null,
    paymentCounts: c?.paymentCounts ?? { withAggregation: 0, withoutAggregation: 0 },
  };
}

export const amapPaymentToJson = (p: AMAPPayment) => ({
  id: p.id,
  periodId: p.periodId,
  holder: p.holder,
  amount: p.amount,
  method: p.method,
  paidAt: p.paidAt.toISOString(),
});
