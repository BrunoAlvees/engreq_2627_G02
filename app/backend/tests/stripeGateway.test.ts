import { afterEach, describe, expect, it, vi } from 'vitest';
import { StripeGateway } from '../src/payments/stripeGateway.js';

// US4 phase 2 (Bruno, 10/12): the Stripe REST calls with a fake fetch (no network, no key).
const input = { subscriptionId: 's1', amount: { cents: 1232, currency: 'EUR' as const }, description: 'FAIR-AMAP · BioGoods', successUrl: 'https://x/ok', cancelUrl: 'https://x/no' };
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe('StripeGateway.createCheckout', () => {
  it('leaves out a payment method that is not active in the Stripe account, and pays with the others', async () => {
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(String(init.body));
      return sent.length === 1
        ? answer(400, { error: { param: 'allowed_payment_method_types', message: 'The payment method type "mb_way" is invalid. Please ensure the provided type is activated in your dashboard.' } })
        : answer(200, { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/cs_test_1' });
    }));
    const stripe = new StripeGateway('sk_test_fake');
    expect(await stripe.createCheckout(input)).toEqual({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/cs_test_1' });
    expect(sent[0]).toContain(encodeURIComponent('allowed_payment_method_types[1]') + '=mb_way');
    expect(sent[0]).not.toMatch(/(^|&)payment_method_types/);
    expect(sent[1]).not.toContain('mb_way');
    expect(sent[1]).toContain('multibanco');
  });

  it('any other refusal answers 503 PAYMENT_PROVIDER_ERROR (not 502, which Cloudflare replaces)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(400, { error: { message: 'Amount must be at least €0.50 eur' } })));
    await expect(new StripeGateway('sk_test_fake').createCheckout(input)).rejects.toMatchObject({ status: 503, code: 'PAYMENT_PROVIDER_ERROR' });
  });
});
