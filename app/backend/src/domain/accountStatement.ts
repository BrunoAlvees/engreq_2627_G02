import { randomUUID } from 'node:crypto';
import { DomainError, invalid, notFound } from './errors.js';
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
export const HOLDER_KINDS = ['CO_PRODUCER', 'PRODUCER'] as const;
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
}

// Storage port: memory for now (tests and the first deploy), PostgreSQL once US4 is in main (story file, A6).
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
export function calculateStatements(
  periodId: string,
  subscriptions: Subscription[],
  previous: AccountStatement[],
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

// ---- Service (what the REST routes call) -------------------------------------------------------------------

const conflict = (code: string, message: string) => new DomainError(409, code, message);

export interface CalculationResult {
  calculation: PeriodCalculation;
  created: boolean; // true on the first calculation of the period (201), false when it replaced one (200)
}

export class AccountStatementService {
  constructor(
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod' | 'listPeriods'>,
    private readonly subscriptions: SubscriptionSource,
    private readonly statements: AccountStatementRepository,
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

  private async calculateOne(periodId: string, previous: AccountStatement[]): Promise<PeriodCalculation> {
    const lines = calculateStatements(periodId, await this.subscriptions.listSubscriptions(periodId), previous);
    return this.statements.saveCalculation({
      periodId,
      calculatedAt: new Date(),
      statements: lines.map((s) => ({ id: randomUUID(), ...s })),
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
  };
}
