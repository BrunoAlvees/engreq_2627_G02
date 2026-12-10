import type { CheckoutStatus, PaymentGateway } from '../domain/subscriptionPayment.js';

// Stripe Checkout through its REST API (built-in fetch, no SDK). Test mode only in this project: with a live key
// payments stay off, so no real card can be charged by mistake.
// Configuration (environment, never committed; the repository is public):
//   STRIPE_SECRET_KEY   sk_test_... (or a restricted rk_test_... key with Checkout Sessions write)
// Without it, paying answers 503 PAYMENTS_NOT_CONFIGURED and the rest of the platform works as before.
const API = 'https://api.stripe.com/v1';

export class StripeGateway implements PaymentGateway {
  readonly ready = true;
  constructor(private readonly secretKey: string) {}

  private async call(method: 'GET' | 'POST', path: string, form?: Record<string, string>) {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, data };
  }

  async createCheckout(input: Parameters<PaymentGateway['createCheckout']>[0]) {
    const { status, data } = await this.call('POST', '/checkout/sessions', {
      mode: 'payment',
      // Card (Apple Pay and Google Pay show inside it), MB WAY and Multibanco reference (Bruno, 10/12).
      'payment_method_types[0]': 'card',
      'payment_method_types[1]': 'mb_way',
      'payment_method_types[2]': 'multibanco',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(input.amount.cents),
      'line_items[0][price_data][product_data][name]': input.description,
      client_reference_id: input.subscriptionId,
      'metadata[subscriptionId]': input.subscriptionId,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
    if (status !== 200) throw new Error(`Stripe refused the checkout session (${status}): ${JSON.stringify(data.error ?? data)}`);
    return { id: String(data.id), url: String(data.url) };
  }

  async findCheckout(id: string) {
    const { status, data } = await this.call('GET', `/checkout/sessions/${encodeURIComponent(id)}`);
    if (status === 404) return undefined;
    if (status !== 200) throw new Error(`Stripe did not return the checkout session (${status})`);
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
