import { randomUUID } from 'node:crypto';
import { addMonths, CalendarDate } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { DomainError, invalid, notFound } from './errors.js';
import { instalmentCount, type PaymentOption, type PeriodOfferRepository } from './periodOffer.js';
import { type Subscription, type SubscriptionService, todayInPortugal } from './subscription.js';
import type { SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Money } from './types.js';

// US4 phase 2 (Bruno, 10/12): the co-producer pays a subscription by card through Stripe Checkout, in test mode
// (interviews 10/11: the client accepts a payment provider such as Stripe). Each payment is the next amount due
// under the payment option chosen in the subscription (US3, D14):
//   UPFRONT       everything still due;
//   MONTHLY       one instalment (the total divided by the number of instalments), the last one takes the rest;
//   PER_DELIVERY  the value of the next delivery not paid yet.
// The payment is recorded when the co-producer comes back from Stripe and the server checks with Stripe that the
// checkout session is paid (never trusting the browser). US5 then counts it in the amounts and balances.
// Methods (Bruno, 10/12): card (with Apple Pay and Google Pay), MB WAY and Multibanco reference. A Multibanco
// reference is paid later at an ATM or home banking: the payment stays PENDING and is checked again with Stripe
// each time the co-producer opens their subscriptions; only PAID payments count in US5.
//
// Payment plan (Bruno, 10/12): each option gives due dates, so the screens show "next payment: X € by <date>" and
// the AMAP management sees who is late (OVERDUE: the due date has passed and it is not paid):
//   UPFRONT       the total, by the first delivery;
//   MONTHLY       n instalments, the first by the first delivery, then the same day of each following month;
//   PER_DELIVERY  the value of each delivery, on that delivery day.
// The co-producer may pay the next payment or everything still due. When a co-producer pays the farm in hand (cash,
// MB WAY to the farmer, bank transfer), the AMAP management records it (method other than STRIPE), so the balances
// stay right; an exception to D14 decided by Bruno on 10/12 (in the AMAPs today many pay at the delivery).

export const PAYMENT_METHODS = ['STRIPE', 'CASH', 'MB_WAY', 'BANK_TRANSFER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface Payment {
  id: string;
  subscriptionId: string;
  amount: Money;
  method: PaymentMethod; // STRIPE: paid in the app; the others: recorded by the AMAP management
  checkoutSessionId: string | null; // Stripe Checkout Session id (one payment per session); null when recorded
  status: 'PAID' | 'PENDING'; // PENDING: Multibanco reference not paid yet
  paidAt: Date; // when recorded (PENDING) or confirmed (PAID)
}

export interface PaymentRepository {
  // Recording the same checkout session twice returns the payment already recorded (PENDING may become PAID).
  // A recorded payment (no session) is always added.
  add(p: Payment): Promise<Payment>;
  markPaid(id: string, paidAt: Date): Promise<void>;
  remove(id: string): Promise<void>; // a Multibanco reference that expired unpaid
  listBySubscription(subscriptionId: string): Promise<Payment[]>;
}

// Port to the payment provider (Stripe in production, a fake in the tests).
export interface PaymentGateway {
  ready: boolean; // false when no key is configured: paying answers 503
  createCheckout(input: {
    subscriptionId: string;
    amount: Money;
    description: string;
    successUrl: string; // may contain {CHECKOUT_SESSION_ID}
    cancelUrl: string;
  }): Promise<{ id: string; url: string }>;
  // paid; pending: completed but the money is not in yet (Multibanco); open: not finished; expired: never paid.
  findCheckout(id: string): Promise<{ status: CheckoutStatus; amount: Money; subscriptionId: string } | undefined>;
}

export type CheckoutStatus = 'paid' | 'pending' | 'open' | 'expired';

export type InstalmentStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'DUE';
export interface Instalment {
  dueDate: CalendarDate;
  amount: Money;
  status: InstalmentStatus; // PENDING: covered by a Multibanco reference not paid yet; DUE: not paid, not late yet
}

export interface PaymentSummary {
  total: Money;
  paid: Money;
  remaining: Money; // total − paid; negative is a credit (US5)
  pending: Money; // Multibanco references issued and not paid yet
  dueNow: Money; // the next payment under the chosen option, after the pending ones; 0 when nothing is due
  nextDueDate: CalendarDate | null; // the date of that payment
  overdue: Money; // what should have been paid by yesterday and is not
  plan: Instalment[];
}

const eur = (cents: number): Money => ({ cents, currency: 'EUR' });
const notAllowedAmount = () => invalid('INVALID_AMOUNT', 'amount.cents must be a whole number of cents above 0');
const aboveRemaining = () => new DomainError(409, 'AMOUNT_ABOVE_REMAINING', 'the amount is more than what is still to pay');
const notConfigured = () => new DomainError(503, 'PAYMENTS_NOT_CONFIGURED', 'card payments are not configured on this server');
const nothingToPay = () => new DomainError(409, 'NOTHING_TO_PAY', 'there is nothing to pay on this subscription now');
const notCompleted = () => new DomainError(409, 'PAYMENT_NOT_COMPLETED', 'the payment was not completed');
// Stripe refuses a charge under 0,50 € (its minimum for EUR): such an amount is paid to the farm, and the AMAP
// management records it (US4 review D12, Jakub 12/12).
export const STRIPE_MINIMUM_CENTS = 50;
const belowMinimum = () =>
  new DomainError(409, 'BELOW_PAYMENT_MINIMUM', 'amounts under 0.50 EUR cannot be paid in the app: pay them to the farm');

type Priced = Awaited<ReturnType<SubscriptionService['priced']>>;

// The payment plan of a subscription (see the top of this file), before looking at what is paid.
// dateOf: the calendar date of a delivery date id. periodEnd (D18): no instalment is due after the period's end, so
// a subscription that starts late in the period has fewer, larger instalments (at least one).
export function paymentPlan(
  s: Priced,
  option: PaymentOption | undefined,
  dateOf: (id: string) => CalendarDate,
  periodEnd?: CalendarDate,
): { dueDate: CalendarDate; cents: number }[] {
  const total = s.total.cents;
  const byDate = new Map<string, number>();
  for (const l of s.lines) byDate.set(l.deliveryDateId, (byDate.get(l.deliveryDateId) ?? 0) + l.value.cents);
  const deliveries = [...byDate].map(([id, cents]) => ({ dueDate: dateOf(id), cents })).sort((a, b) => a.dueDate.compareTo(b.dueDate));
  if (deliveries.length === 0 || total <= 0) return [];
  const first = deliveries[0].dueDate;
  if (option?.schedule === 'PER_DELIVERY') return deliveries;
  if (option?.schedule === 'MONTHLY') {
    const count = periodEnd ? instalmentCount(option, first, periodEnd) : option.instalments;
    const each = Math.ceil(total / count);
    const plan = [];
    for (let k = 0, left = total; k < count && left > 0; k++, left -= each) plan.push({ dueDate: addMonths(first, k), cents: Math.min(each, left) });
    return plan;
  }
  return [{ dueDate: first, cents: total }];
}

// Walks the plan with what is paid and pending: what each instalment is, what is due next and what is late.
export function planStatus(plan: { dueDate: CalendarDate; cents: number }[], paid: number, pending: number, today: CalendarDate) {
  let cumulative = 0;
  let dueNow = 0;
  let nextDueDate: CalendarDate | null = null;
  let overdue = 0;
  const instalments: Instalment[] = plan.map(({ dueDate, cents }) => {
    const before = cumulative;
    cumulative += cents;
    let status: InstalmentStatus;
    if (cumulative <= paid) status = 'PAID';
    else if (cumulative <= paid + pending) status = 'PENDING';
    else {
      status = dueDate.compareTo(today) < 0 ? 'OVERDUE' : 'DUE';
      const open = cumulative - Math.max(before, paid + pending);
      if (status === 'OVERDUE') overdue += open;
      if (!nextDueDate) [nextDueDate, dueNow] = [dueDate, open];
    }
    return { dueDate, amount: eur(cents), status };
  });
  return { instalments, dueNow, nextDueDate: nextDueDate as CalendarDate | null, overdue };
}

export class PaymentService {
  constructor(
    private readonly subscriptions: SubscriptionService,
    private readonly offers: PeriodOfferRepository,
    private readonly payments: PaymentRepository,
    private readonly gateway: PaymentGateway,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
    private readonly today: () => CalendarDate = todayInPortugal,
  ) {}

  get ready() {
    return this.gateway.ready;
  }

  async summary(s: Subscription): Promise<PaymentSummary> {
    const priced = await this.subscriptions.priced(s);
    const list = await this.refreshPending(s.id);
    const paid = list.filter((p) => p.status === 'PAID').reduce((sum, p) => sum + p.amount.cents, 0);
    const pending = list.filter((p) => p.status === 'PENDING').reduce((sum, p) => sum + p.amount.cents, 0);
    const option = (await this.offers.find(s.periodOfferId))?.paymentOptions.find((o) => o.id === s.paymentOptionId);
    const period = await this.periods.findPeriod(s.periodId);
    const dates = new Map(period?.deliveryDates.map((d) => [d.id, d.date]) ?? []);
    const plan = paymentPlan(priced, option, (id) => dates.get(id) ?? this.today(), period?.dates.end);
    const status = planStatus(plan, paid, pending, this.today());
    return {
      total: priced.total,
      paid: eur(paid),
      remaining: eur(priced.total.cents - paid),
      pending: eur(pending),
      dueNow: eur(status.dueNow),
      nextDueDate: status.nextDueDate,
      overdue: eur(status.overdue),
      plan: status.instalments,
    };
  }

  async listPayments(subscriptionId: string) {
    return this.payments.listBySubscription(subscriptionId);
  }

  // AMAP management: a payment made to the farm outside the app (cash, MB WAY to the farmer, bank transfer).
  // Callers check that the actor manages the subscription's AMAP (src/access/policy.ts).
  async record(s: Subscription, input: { amount?: unknown; method?: unknown; paidOn?: unknown }): Promise<Payment> {
    const cents = (input.amount as { cents?: unknown } | undefined)?.cents;
    if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) throw notAllowedAmount();
    const method = input.method;
    if (typeof method !== 'string' || method === 'STRIPE' || !(PAYMENT_METHODS as readonly string[]).includes(method)) {
      throw invalid('INVALID_METHOD', 'method must be CASH, MB_WAY or BANK_TRANSFER');
    }
    const paidOn = input.paidOn === undefined ? this.today() : CalendarDate.parse(input.paidOn, 'paidOn');
    if (paidOn.compareTo(this.today()) > 0) throw invalid('DATE_IN_FUTURE', 'paidOn cannot be after today');
    const { remaining, pending } = await this.summary(s);
    if (cents > remaining.cents - pending.cents) throw aboveRemaining();
    return this.payments.add({
      id: randomUUID(), subscriptionId: s.id, amount: eur(cents), method: method as PaymentMethod,
      checkoutSessionId: null, status: 'PAID', paidAt: paidOn.toUtcDate(),
    });
  }

  // Asks Stripe again about the Multibanco references not paid yet (no webhook needed).
  private async refreshPending(subscriptionId: string): Promise<Payment[]> {
    const list = await this.payments.listBySubscription(subscriptionId);
    if (!this.gateway.ready || !list.some((p) => p.status === 'PENDING')) return list;
    for (const p of list.filter((x) => x.status === 'PENDING' && x.checkoutSessionId)) {
      // Stripe not answering: the reference stays PENDING and is asked again next time (the screens still load).
      const session = await this.gateway.findCheckout(p.checkoutSessionId!).catch(() => undefined);
      if (session?.status === 'paid') await this.payments.markPaid(p.id, new Date());
      else if (session?.status === 'expired') await this.payments.remove(p.id);
    }
    return this.payments.listBySubscription(subscriptionId);
  }

  // Starts a Stripe Checkout for the next payment (NEXT) or for everything still due (ALL); the browser goes to
  // the returned url.
  async checkout(personId: string, subscriptionId: string, appUrl: string, scope: unknown = 'NEXT') {
    if (scope !== 'NEXT' && scope !== 'ALL') throw invalid('INVALID_SCOPE', 'scope must be NEXT or ALL');
    const s = await this.subscriptions.own(personId, subscriptionId);
    if (!this.gateway.ready) throw notConfigured();
    const summary = await this.summary(s);
    const amount = scope === 'ALL' ? eur(summary.remaining.cents - summary.pending.cents) : summary.dueNow;
    if (amount.cents <= 0) throw nothingToPay();
    if (amount.cents < STRIPE_MINIMUM_CENTS) throw belowMinimum();
    const session = await this.gateway.createCheckout({
      subscriptionId: s.id,
      amount,
      description: `FAIR-AMAP · ${(await this.catalogue.findProducer(s.producerId))?.name ?? ''}`,
      successUrl: `${appUrl}/coproducer/mine?subscription=${encodeURIComponent(s.id)}&checkout={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${appUrl}/coproducer/mine`,
    });
    return { checkoutUrl: session.url, amount };
  }

  // Back from Stripe: records the payment once Stripe says that session is paid, for this subscription.
  async confirm(personId: string, subscriptionId: string, checkoutSessionId: unknown): Promise<Payment> {
    const s = await this.subscriptions.own(personId, subscriptionId);
    if (!this.gateway.ready) throw notConfigured();
    if (typeof checkoutSessionId !== 'string' || checkoutSessionId === '') throw notFound('Checkout session');
    const session = await this.gateway.findCheckout(checkoutSessionId);
    if (!session || session.subscriptionId !== s.id) throw notFound('Checkout session');
    if (session.status !== 'paid' && session.status !== 'pending') throw notCompleted();
    const status = session.status === 'paid' ? 'PAID' : 'PENDING';
    const recorded = await this.payments.add({
      id: randomUUID(), subscriptionId: s.id, amount: session.amount, method: 'STRIPE', checkoutSessionId, status, paidAt: new Date(),
    });
    if (recorded.status === 'PENDING' && status === 'PAID') await this.payments.markPaid(recorded.id, new Date());
    return { ...recorded, status };
  }

}

// What is paid or pending on a subscription, in cents: PENDING counts too (a Multibanco reference was issued). Wired
// into SubscriptionService (cancel and change, review D1).
export const paidOrPendingIn = (payments: PaymentRepository) => async (subscriptionId: string) =>
  (await payments.listBySubscription(subscriptionId)).reduce((sum, p) => sum + p.amount.cents, 0);
