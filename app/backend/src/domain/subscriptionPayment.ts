import { randomUUID } from 'node:crypto';
import type { CatalogueRepository } from './catalogue.js';
import { DomainError, notFound } from './errors.js';
import type { PaymentOption, PeriodOfferRepository } from './periodOffer.js';
import type { Subscription, SubscriptionService } from './subscription.js';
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

export interface Payment {
  id: string;
  subscriptionId: string;
  amount: Money;
  checkoutSessionId: string; // Stripe Checkout Session id: one payment per session
  status: 'PAID' | 'PENDING'; // PENDING: Multibanco reference not paid yet
  paidAt: Date; // when recorded (PENDING) or confirmed (PAID)
}

export interface PaymentRepository {
  // Recording the same checkout session twice returns the payment already recorded (PENDING may become PAID).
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

export interface PaymentSummary {
  total: Money;
  paid: Money;
  remaining: Money; // total − paid; negative is a credit (US5)
  pending: Money; // Multibanco references issued and not paid yet
  dueNow: Money; // the next payment under the chosen option, after the pending ones; 0 when nothing is due
}

const eur = (cents: number): Money => ({ cents, currency: 'EUR' });
const notConfigured = () => new DomainError(503, 'PAYMENTS_NOT_CONFIGURED', 'card payments are not configured on this server');
const nothingToPay = () => new DomainError(409, 'NOTHING_TO_PAY', 'there is nothing to pay on this subscription now');
const notCompleted = () => new DomainError(409, 'PAYMENT_NOT_COMPLETED', 'the payment was not completed');

type Priced = Awaited<ReturnType<SubscriptionService['priced']>>;

// The next amount due under the option (see the top of this file).
export function dueNow(s: Priced, option: PaymentOption | undefined, paidCents: number): number {
  const total = s.total.cents;
  const remaining = total - paidCents;
  if (remaining <= 0) return 0;
  if (option?.schedule === 'MONTHLY') return Math.min(remaining, Math.ceil(total / option.instalments));
  if (option?.schedule === 'PER_DELIVERY') {
    let cumulative = 0;
    for (const dateId of [...new Set(s.lines.map((l) => l.deliveryDateId))]) {
      cumulative += s.lines.filter((l) => l.deliveryDateId === dateId).reduce((sum, l) => sum + l.value.cents, 0);
      if (cumulative > paidCents) return cumulative - paidCents;
    }
  }
  return remaining;
}

export class PaymentService {
  constructor(
    private readonly subscriptions: SubscriptionService,
    private readonly offers: PeriodOfferRepository,
    private readonly payments: PaymentRepository,
    private readonly gateway: PaymentGateway,
    private readonly catalogue: CatalogueRepository,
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
    return {
      total: priced.total,
      paid: eur(paid),
      remaining: eur(priced.total.cents - paid),
      pending: eur(pending),
      dueNow: eur(dueNow(priced, option, paid + pending)),
    };
  }

  // Asks Stripe again about the Multibanco references not paid yet (no webhook needed).
  private async refreshPending(subscriptionId: string): Promise<Payment[]> {
    const list = await this.payments.listBySubscription(subscriptionId);
    if (!this.gateway.ready || !list.some((p) => p.status === 'PENDING')) return list;
    for (const p of list.filter((x) => x.status === 'PENDING')) {
      const session = await this.gateway.findCheckout(p.checkoutSessionId);
      if (session?.status === 'paid') await this.payments.markPaid(p.id, new Date());
      else if (session?.status === 'expired') await this.payments.remove(p.id);
    }
    return this.payments.listBySubscription(subscriptionId);
  }

  // Starts a Stripe Checkout for the amount due now; the browser goes to the returned url.
  async checkout(personId: string, subscriptionId: string, appUrl: string) {
    const s = await this.subscriptions.own(personId, subscriptionId);
    if (!this.gateway.ready) throw notConfigured();
    const { dueNow: amount } = await this.summary(s);
    if (amount.cents <= 0) throw nothingToPay();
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
    const recorded = await this.payments.add({ id: randomUUID(), subscriptionId: s.id, amount: session.amount, checkoutSessionId, status, paidAt: new Date() });
    if (recorded.status === 'PENDING' && status === 'PAID') await this.payments.markPaid(recorded.id, new Date());
    return { ...recorded, status };
  }

  // hasPayments counts PENDING too: a Multibanco reference was issued for this subscription.
  async hasPayments(subscriptionId: string) {
    return (await this.payments.listBySubscription(subscriptionId)).length > 0;
  }
}
