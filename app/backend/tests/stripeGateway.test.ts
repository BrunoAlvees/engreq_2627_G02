import { afterEach, describe, expect, it, vi } from 'vitest';
import { StripeGateway, paymentGatewayFromEnv } from '../src/payments/stripeGateway.js';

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

describe('StripeGateway.createCheckout when Stripe cannot be reached', () => {
  it('answers 503 PAYMENT_PROVIDER_ERROR (not a 500)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    await expect(new StripeGateway('sk_test_fake').createCheckout(input)).rejects.toMatchObject({ status: 503, code: 'PAYMENT_PROVIDER_ERROR' });
  });
});

// What the server believes about a payment comes only from here (PAID counts in US5): the mapping of Stripe's answer.
describe('StripeGateway.findCheckout', () => {
  const session = (fields: Record<string, unknown>) => ({ id: 'cs_test_1', amount_total: 1767, metadata: { subscriptionId: 's1' }, ...fields });
  it.each([
    ['paid by card', { status: 'complete', payment_status: 'paid' }, 'paid'],
    ['Multibanco reference issued, not paid yet', { status: 'complete', payment_status: 'unpaid' }, 'pending'],
    ['never finished and expired', { status: 'expired', payment_status: 'unpaid' }, 'expired'],
    ['still open', { status: 'open', payment_status: 'unpaid' }, 'open'],
  ])('%s gives %s', async (_case, fields, expected) => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(200, session(fields))));
    expect(await new StripeGateway('sk_test_fake').findCheckout('cs_test_1')).toEqual({
      status: expected, amount: { cents: 1767, currency: 'EUR' }, subscriptionId: 's1',
    });
  });

  it('an unknown session is undefined; any other Stripe error answers 503', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(404, { error: { message: 'No such checkout.session' } })));
    expect(await new StripeGateway('sk_test_fake').findCheckout('cs_test_x')).toBeUndefined();
    vi.stubGlobal('fetch', vi.fn(async () => answer(500, {})));
    await expect(new StripeGateway('sk_test_fake').findCheckout('cs_test_1')).rejects.toMatchObject({ status: 503, code: 'PAYMENT_PROVIDER_ERROR' });
  });
});

// Test mode only: a live key never turns payments on, so no real card is charged by mistake.
describe('paymentGatewayFromEnv', () => {
  it.each([
    ['no key', undefined, false],
    ['a blank key', '  ', false],
    ['a live key', 'sk_live_abc', false],
    ['a live restricted key', 'rk_live_abc', false],
    ['a test key', 'sk_test_abc', true],
    ['a restricted test key', 'rk_test_abc', true],
  ])('%s: payments on = %s', (_case, key, on) => {
    expect(paymentGatewayFromEnv({ STRIPE_SECRET_KEY: key }).gateway.ready).toBe(on);
  });
});
