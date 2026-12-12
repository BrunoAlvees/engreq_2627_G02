import { DomainError } from '../domain/errors.js';
import type { CheckoutStatus, PaymentGateway } from '../domain/subscriptionPayment.js';

// Stripe Checkout through its REST API (built-in fetch, no SDK). Test mode only in this project: with a live key
// payments stay off, so no real card can be charged by mistake.
// Configuration (environment, never committed; the repository is public):
//   STRIPE_SECRET_KEY   sk_test_... (or a restricted rk_test_... key with Checkout Sessions write)
// Without it, paying answers 503 PAYMENTS_NOT_CONFIGURED and the rest of the platform works as before.
const API = 'https://api.stripe.com/v1';

// 503, not 502: Cloudflare (in front of the published app) replaces a 502 answer with its own error page.
const providerError = () =>
  new DomainError(503, 'PAYMENT_PROVIDER_ERROR', 'the payment provider refused the payment; try again later');

export class StripeGateway implements PaymentGateway {
  readonly ready = true;
  constructor(private readonly secretKey: string) {}

  private async call(method: 'GET' | 'POST', path: string, form?: Record<string, string>) {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form ? new URLSearchParams(form).toString() : undefined,
      });
    } catch (e) {
      // Network or DNS failure: Stripe could not be reached.
      console.error(`Stripe could not be reached: ${(e as Error).message}`);
      throw providerError();
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, data };
  }

  // Card (Apple Pay and Google Pay show inside it), MB WAY and Multibanco reference (Bruno, 10/12). A method not
  // active in the Stripe account makes Stripe refuse the whole session: it is then left out (and logged), so the
  // co-producer can still pay with the others. Stripe API 2026-09-30 and later: `allowed_payment_method_types`
  // (the old `payment_method_types` is refused with 400; Stripe changelog, seen in the sandbox logs on 10/12).
  private methods = ['card', 'mb_way', 'multibanco'];

  async createCheckout(input: Parameters<PaymentGateway['createCheckout']>[0]) {
    for (;;) {
      const { status, data } = await this.call('POST', '/checkout/sessions', {
        mode: 'payment',
        ...Object.fromEntries(this.methods.map((m, i) => [`allowed_payment_method_types[${i}]`, m])),
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'eur',
        'line_items[0][price_data][unit_amount]': String(input.amount.cents),
        'line_items[0][price_data][product_data][name]': input.description,
        client_reference_id: input.subscriptionId,
        'metadata[subscriptionId]': input.subscriptionId,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
      });
      if (status === 200) return { id: String(data.id), url: String(data.url) };
      const error = (data.error ?? {}) as { param?: string; message?: string };
      const refused = this.methods.find((m) => m !== 'card' && (error.message ?? '').includes(m));
      if (status === 400 && refused) {
        console.warn(`Stripe: payment method ${refused} is not active in this account; paying without it`);
        this.methods = this.methods.filter((m) => m !== refused);
        continue;
      }
      console.error(`Stripe refused the checkout session (${status}): ${error.message ?? ''}`);
      throw providerError();
    }
  }

  async findCheckout(id: string) {
    const { status, data } = await this.call('GET', `/checkout/sessions/${encodeURIComponent(id)}`);
    if (status === 404) return undefined;
    if (status !== 200) {
      console.error(`Stripe did not return the checkout session (${status})`);
      throw providerError();
    }
    const metadata = (data.metadata ?? {}) as Record<string, string>;
    // complete + unpaid: a Multibanco reference was issued and is waiting to be paid.
    const checkout: CheckoutStatus =
      data.payment_status === 'paid' ? 'paid' : data.status === 'complete' ? 'pending' : data.status === 'expired' ? 'expired' : 'open';
    return {
      status: checkout,
      amount: { cents: Number(data.amount_total ?? 0), currency: 'EUR' as const },
      subscriptionId: metadata.subscriptionId ?? '',
    };
  }
}

// No key: payments are off.
export const paymentsOff: PaymentGateway = {
  ready: false,
  createCheckout: async () => {
    throw new Error('payments are not configured');
  },
  findCheckout: async () => undefined,
};

export function paymentGatewayFromEnv(env: NodeJS.ProcessEnv): { gateway: PaymentGateway; description: string } {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) return { gateway: paymentsOff, description: 'off (STRIPE_SECRET_KEY not set)' };
  // Not a test key: payments stay off (the rest of the platform keeps working); the log says why.
  if (!/^(sk|rk)_test_/.test(key)) return { gateway: paymentsOff, description: 'off (STRIPE_SECRET_KEY is not a test-mode key)' };
  return { gateway: new StripeGateway(key), description: 'Stripe Checkout, test mode' };
}
