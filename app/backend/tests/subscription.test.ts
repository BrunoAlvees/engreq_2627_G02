import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { activeSupply } from './activeSupply.js';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { AccountStatementService } from '../src/domain/accountStatement.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DomainError } from '../src/domain/errors.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { RecordedSubscriptionSource, SubscriptionService } from '../src/domain/subscription.js';
import { type CheckoutStatus, type PaymentGateway, PaymentService, paidOrPendingIn, paymentPlan, planStatus } from '../src/domain/subscriptionPayment.js';
import { InMemoryPaymentRepository } from '../src/repositories/inMemoryPaymentRepository.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US4: "As a Co-producer I want to subscribe to the offer created by the Producers, choosing the products and the
// quantities I want to receive on each date, and the form and splitting of the payment from the options available."
// Each describe is named after its acceptance criterion: _bmad-output/implementation-artifacts/us4-co-producer-subscription.md
// Real sign-in (task T6): the co-producer is the signed-in person. "Today" is fixed so dates can pass in the tests.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let today: CalendarDate;
let porto: string;
let period: string; // open, dates 12/01, 26/01, 09/02 2027
let dates: string[];
let bioOffer: string; // BioGoods' PeriodOffer: basket on all dates, eggs on 12/01; upfront or 3 monthly instalments
let serrinhaOffer: string; // Serrinha's PeriodOffer: olive oil on 26/01; upfront
let basket: string;
let eggs: string;
let oil: string;
let bioOptions: { id: string; schedule: string }[];
let serrinhaOption: string;
let bioGoods: string;
let serrinha: string;
let bioOfferService: PeriodOfferService;
let catalogueService: CatalogueService;
// Fake Stripe: sessions created here; the test marks one paid as Stripe would after the card is accepted.
let sessions: Map<string, { subscriptionId: string; amount: { cents: number; currency: 'EUR' }; status: CheckoutStatus; successUrl: string }>;
let gatewayReady: boolean;
let stripeDown: boolean; // Stripe not answering (findCheckout fails as the real gateway does: 503)
const fakeStripe: PaymentGateway = {
  get ready() {
    return gatewayReady;
  },
  async createCheckout(input) {
    const id = `cs_test_${sessions.size + 1}`;
    sessions.set(id, { subscriptionId: input.subscriptionId, amount: input.amount, status: 'open', successUrl: input.successUrl });
    return { id, url: `https://checkout.stripe.test/${id}` };
  },
  async findCheckout(id) {
    if (stripeDown) throw new DomainError(503, 'PAYMENT_PROVIDER_ERROR', 'Stripe is not answering');
    return sessions.get(id);
  },
};

async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
const line = (offerKind: string, offerId: string, deliveryDateId: string, quantity = 1) => ({ offerKind, offerId, deliveryDateId, quantity });

beforeEach(async () => {
  today = CalendarDate.parse('2027-01-01', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const accessRepository = new InMemoryAccessRepository();
  const catalogue = new CatalogueService(catalogueRepository, offerRepository);
  const periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  bioOfferService = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository, (id) =>
    subscriptionRepository.hasSubscriptions(id),
  );
  catalogueService = catalogue;
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  sessions = new Map();
  gatewayReady = true;
  stripeDown = false;
  const paymentRepository = new InMemoryPaymentRepository();
  const subscriptions = new SubscriptionService(
    subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today,
    paidOrPendingIn(paymentRepository),
  );
  const payments = new PaymentService(subscriptions, offerRepository, paymentRepository, fakeStripe, catalogueRepository, periodRepository, () => today);
  const source = new RecordedSubscriptionSource(subscriptionRepository, catalogueRepository, paymentRepository);
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: bioOfferService, subscriptions, payments, appUrl: 'https://fairamap.test',
    accounts: new AccountStatementService(periodRepository, source, new InMemoryAccountStatementRepository()),
    kpis: new ManagementKpiService(periodRepository, source),
  });

  // AMAP Porto with two farms that supply it, a manager and two co-producers; AMAP Braga with its own co-producer.
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  const braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeCoProducer(await person('Luisa Marques', 'luisa@example.org'), porto);
  await access.makeCoProducer(await person('Ana Costa', 'ana@example.org'), porto);
  await access.makeCoProducer(await person('Rui Braga', 'rui@example.org'), braga);

  // Catalogues (US1)
  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const potato = (await catalogue.createProduct(bioGoods, { name: 'Potato', description: 'Waxy', photoUrl: PHOTO, typeId: type, unit: 'KG' })).id;
  const egg = (await catalogue.createProduct(bioGoods, { name: 'Eggs', description: 'Free range', photoUrl: PHOTO, typeId: type, unit: 'DOZEN' })).id;
  eggs = (await catalogue.createSimpleOffer(bioGoods, { productId: egg, packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350 } })).id;
  basket = (
    await catalogue.createBasket(bioGoods, {
      name: 'Farm basket', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 },
      composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
    })
  ).id;
  const olive = (await catalogue.createProduct(serrinha, { name: 'Olive oil', description: 'Extra virgin', photoUrl: PHOTO, typeId: type, unit: 'L' })).id;
  oil = (await catalogue.createSimpleOffer(serrinha, { productId: olive, packaging: { amount: 0.75, unit: 'L' }, referencePrice: { cents: 1200 } })).id;

  // Open period (US2) and the two offers (US3)
  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26', '2027-02-09']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period);
  const bio = await bioOfferService.create(bioGoods, {
    periodId: period,
    lines: [
      { offerKind: 'composite', offerId: basket, deliveryDateIds: dates },
      { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] },
    ],
    paymentOptions: [{ schedule: 'UPFRONT' }, { schedule: 'MONTHLY', instalments: 3 }],
  });
  bioOffer = bio.id;
  bioOptions = bio.paymentOptions;
  const serr = await bioOfferService.create(serrinha, {
    periodId: period,
    lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[1]] }],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  });
  serrinhaOffer = serr.id;
  serrinhaOption = serr.paymentOptions[0].id;
});

const luisaSubscribesToBioGoods = async () => {
  const luisa = await signIn('luisa@example.org');
  const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
    periodOfferId: bioOffer,
    paymentOptionId: bioOptions[1].id,
    lines: [line('composite', basket, dates[0]), line('composite', basket, dates[1]), line('composite', basket, dates[2]), line('simple', eggs, dates[0])],
  });
  return { luisa, res };
};

describe('AC1 the co-producer sees the offers of the open period, by farm', () => {
  it('lists each farm that supplies the AMAP with its items, prices, dates and payment options', async () => {
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.get(`/api/subscription-periods/${period}/period-offers`);
    expect(res.status).toBe(200);
    expect(res.body.deliveryDates.map((d: { date: string }) => d.date)).toEqual(['2027-01-12', '2027-01-26', '2027-02-09']);
    expect(res.body.offers.map((o: { producer: { name: string } }) => o.producer.name)).toEqual(['BioGoods', 'Quinta da Serrinha']);
    const [bio] = res.body.offers;
    expect(bio.items).toEqual([
      expect.objectContaining({ offerKind: 'composite', name: 'Farm basket', packaging: null, referencePrice: { cents: 1650, currency: 'EUR' }, deliveryDateIds: dates }),
      expect.objectContaining({ offerKind: 'simple', name: 'Eggs', packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350, currency: 'EUR' }, deliveryDateIds: [dates[0]] }),
    ]);
    expect(bio.paymentOptions.map((o: { schedule: string }) => o.schedule)).toEqual(['UPFRONT', 'MONTHLY']);
    // Review D5: the real number of instalments for each first delivery, so the form shows the server's plan.
    expect(bio.paymentOptions[1].instalmentsByFirstDelivery).toEqual({ [dates[0]]: 3, [dates[1]]: 3, [dates[2]]: 3 });
    expect(bio.paymentOptions[0].instalmentsByFirstDelivery).toBeUndefined();
  });

  it('leaves out a farm that no longer supplies the AMAP (P6), and its offer answers 404', async () => {
    const manager = await signIn('gestao@porto.example');
    expect((await manager.put(`/api/amaps/${porto}/producers/${serrinha}`).send({ status: 'INACTIVE' })).status).toBe(200);
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.get(`/api/subscription-periods/${period}/period-offers`);
    expect(res.body.offers.map((o: { producer: { name: string } }) => o.producer.name)).toEqual(['BioGoods']);
    const subscribed = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: serrinhaOffer, paymentOptionId: serrinhaOption, lines: [line('simple', oil, dates[1])],
    });
    expect(subscribed.status).toBe(404);
  });
});

describe('AC2 subscribing to a farm offer: products, quantities per date and a payment option', () => {
  it('creates the subscription (201) with its lines in date order and its value at reference prices', async () => {
    const { res } = await luisaSubscribesToBioGoods();
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/subscriptions/${res.body.id}`);
    expect(res.body.coProducer.name).toBe('Luisa Marques');
    expect(res.body.paymentOptionId).toBe(bioOptions[1].id);
    expect(res.body.lines.map((l: { deliveryDateId: string }) => l.deliveryDateId)).toEqual([dates[0], dates[0], dates[1], dates[2]]);
    expect(res.body.lines.every((l: { deliveredQuantity: unknown }) => l.deliveredQuantity === null)).toBe(true);
    expect(res.body.total).toEqual({ cents: 3 * 1650 + 350, currency: 'EUR' });
  });

  it('gives one subscription per farm: the same co-producer subscribes to two farms', async () => {
    const { luisa } = await luisaSubscribesToBioGoods();
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: serrinhaOffer, paymentOptionId: serrinhaOption, lines: [line('simple', oil, dates[1], 2)],
    });
    expect(res.status).toBe(201);
    const mine = await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`);
    expect(mine.body.map((s: { total: { cents: number } }) => s.total.cents)).toEqual([3 * 1650 + 350, 2 * 1200]);
  });

  it('refuses a second subscription to the same farm offer (409): the first one is changed instead', async () => {
    const { luisa } = await luisaSubscribesToBioGoods();
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: bioOffer, paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[0])],
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_SUBSCRIBED');
  });
});

describe('AC3 only what the farm offers, on its dates, in whole quantities from 1, and no past dates', () => {
  // Items and dates are named here and resolved in the test (the ids exist only after beforeEach).
  type Case = [kind: string, item: 'basket' | 'eggs' | 'oil', date: number, quantity?: number][];
  it.each<[string, Case, string]>([
    ['nothing chosen', [], 'EMPTY_SUBSCRIPTION'],
    ['an item of another farm', [['simple', 'oil', 1]], 'NOT_IN_OFFER'],
    ['a date the farm does not offer it on', [['simple', 'eggs', 2]], 'DATE_NOT_OFFERED'],
    ['quantity 0', [['composite', 'basket', 0, 0]], 'INVALID_QUANTITY'],
    ['quantity 1.5', [['composite', 'basket', 0, 1.5]], 'INVALID_QUANTITY'],
    ['the same item twice on a date', [['composite', 'basket', 0], ['composite', 'basket', 0]], 'DUPLICATE_LINE'],
  ])('refuses %s (422)', async (_what, cases, code) => {
    const ids = { basket, eggs, oil };
    const lines = cases.map(([kind, item, date, quantity]) => line(kind, ids[item], dates[date], quantity ?? 1));
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({ periodOfferId: bioOffer, paymentOptionId: bioOptions[0].id, lines });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe(code);
  });

  it('refuses a delivery date that is today or already passed (422)', async () => {
    today = CalendarDate.parse('2027-01-12', 'today');
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: bioOffer, paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[0])],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('DATE_PASSED');
  });
});

describe('AC4 the payment option is one of the farm offer', () => {
  it('refuses an option of another farm (422)', async () => {
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: bioOffer, paymentOptionId: serrinhaOption, lines: [line('composite', basket, dates[0])],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_PAYMENT_OPTION');
  });
});

describe('AC5 only a co-producer of the period AMAP subscribes, and only to an open period', () => {
  it('refuses a co-producer of another AMAP, the manager and someone without a session', async () => {
    const body = { periodOfferId: bioOffer, paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[0])] };
    expect((await (await signIn('rui@example.org')).post(`/api/subscription-periods/${period}/subscriptions`).send(body)).status).toBe(403);
    expect((await (await signIn('gestao@porto.example')).post(`/api/subscription-periods/${period}/subscriptions`).send(body)).status).toBe(403);
    expect((await request(app).post(`/api/subscription-periods/${period}/subscriptions`).send(body)).status).toBe(401);
  });

  it('answers 404 for an unknown period or an offer of another period', async () => {
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.post('/api/subscription-periods/nope/subscriptions').send({})).status).toBe(404);
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({ periodOfferId: 'nope', paymentOptionId: 'x', lines: [] });
    expect(res.status).toBe(404);
    // A real offer of the same farm, but in another period of the AMAP.
    const manager = await signIn('gestao@porto.example');
    const autumn = (await manager.post(`/api/amaps/${porto}/subscription-periods`).send({ start: '2027-07-01', end: '2027-12-31' })).body.id;
    const autumnDate = (await manager.post(`/api/subscription-periods/${autumn}/delivery-dates`).send({ date: '2027-07-13' })).body.id;
    expect((await manager.post(`/api/subscription-periods/${autumn}/opening`).send()).status).toBe(200);
    const autumnOffer = await bioOfferService.create(bioGoods, {
      periodId: autumn, lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: [autumnDate] }], paymentOptions: [{ schedule: 'UPFRONT' }],
    });
    const other = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: autumnOffer.id, paymentOptionId: autumnOffer.paymentOptions[0].id, lines: [line('composite', basket, autumnDate)],
    });
    expect(other.status).toBe(404);
  });

  it('refuses to subscribe in a period that is not open yet (409 PERIOD_NOT_OPEN)', async () => {
    const manager = await signIn('gestao@porto.example');
    const draft = (await manager.post(`/api/amaps/${porto}/subscription-periods`).send({ start: '2027-07-01', end: '2027-12-31' })).body.id;
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.post(`/api/subscription-periods/${draft}/subscriptions`).send({ periodOfferId: bioOffer, paymentOptionId: bioOptions[0].id, lines: [] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_NOT_OPEN');
  });
});

describe('AC6 the co-producer reads only their own subscriptions', () => {
  it('shows Luisa hers and Ana none', async () => {
    await luisaSubscribesToBioGoods();
    const luisa = await signIn('luisa@example.org');
    const ana = await signIn('ana@example.org');
    expect((await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body).toHaveLength(1);
    expect((await ana.get(`/api/subscription-periods/${period}/my-subscriptions`)).body).toEqual([]);
  });
});

describe('AC7 changing or cancelling until the first delivery; then it is a commitment', () => {
  it('changes the lines and the payment option (200)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const changed = await luisa.put(`/api/subscriptions/${res.body.id}`).send({
      paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[1], 2)],
    });
    expect(changed.status).toBe(200);
    expect(changed.body.paymentOptionId).toBe(bioOptions[0].id);
    expect(changed.body.total.cents).toBe(2 * 1650);
  });

  it('refuses to move a subscription to another farm offer (422 INVALID_FIELD)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const moved = await luisa.put(`/api/subscriptions/${res.body.id}`).send({
      periodOfferId: serrinhaOffer, paymentOptionId: serrinhaOption, lines: [line('simple', oil, dates[1])],
    });
    expect(moved.status).toBe(422);
    expect(moved.body.error.code).toBe('INVALID_FIELD');
  });

  it('cancels it (204)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    expect((await luisa.delete(`/api/subscriptions/${res.body.id}`)).status).toBe(204);
    expect((await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body).toEqual([]);
  });

  it('refuses both once the first delivery of the subscription has come (409 SUBSCRIPTION_LOCKED)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    today = CalendarDate.parse('2027-01-12', 'today');
    const changed = await luisa.put(`/api/subscriptions/${res.body.id}`).send({ paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[2])] });
    expect(changed.status).toBe(409);
    expect(changed.body.error.code).toBe('SUBSCRIPTION_LOCKED');
    expect((await luisa.delete(`/api/subscriptions/${res.body.id}`)).status).toBe(409);
  });

  it("does not let someone else change or cancel it (404, as if it did not exist)", async () => {
    const { res } = await luisaSubscribesToBioGoods();
    const ana = await signIn('ana@example.org');
    expect((await ana.put(`/api/subscriptions/${res.body.id}`).send({})).status).toBe(404);
    expect((await ana.delete(`/api/subscriptions/${res.body.id}`)).status).toBe(404);
  });
});

describe('AC11 the price is the one agreed when subscribing', () => {
  const setBasketPrice = async (cents: number) => {
    const current = await catalogueService.getBasket(bioGoods, basket);
    const { name, description, photoUrl, composition } = current;
    await catalogueService.updateBasket(bioGoods, basket, { name, description, photoUrl, composition, referencePrice: { cents, currency: 'EUR' } });
  };
  const create = async () => {
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: bioOffer,
      paymentOptionId: bioOptions[0].id,
      lines: [line('composite', basket, dates[0])],
    });
    expect(res.status).toBe(201);
    return { luisa, id: res.body.id as string, price: res.body.lines[0].referencePrice.cents as number };
  };

  it('keeps the total when the catalogue price goes up, also on a date added later', async () => {
    const { luisa, id, price } = await create();
    await setBasketPrice(price + 200);
    const mine = await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`);
    expect(mine.body[0].total.cents).toBe(price);
    const changed = await luisa.put(`/api/subscriptions/${id}`).send({
      paymentOptionId: bioOptions[0].id,
      lines: [line('composite', basket, dates[0]), line('composite', basket, dates[1])],
    });
    expect(changed.status).toBe(200);
    expect(changed.body.total.cents).toBe(2 * price);
  });

  it('uses the new price for an offer subscribed after the change', async () => {
    const { luisa, id, price } = await create();
    await setBasketPrice(price + 200);
    expect((await luisa.delete(`/api/subscriptions/${id}`)).status).toBe(204);
    expect((await create()).price).toBe(price + 200);
  });
});

describe('AC8 the farm can no longer change an offer that has subscriptions (US3 A5)', () => {
  it('answers 409 OFFER_HAS_SUBSCRIPTIONS', async () => {
    await luisaSubscribesToBioGoods();
    await expect(
      bioOfferService.update(bioGoods, bioOffer, { lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: [dates[0]] }], paymentOptions: [{ schedule: 'UPFRONT' }] }),
    ).rejects.toMatchObject({ status: 409, code: 'OFFER_HAS_SUBSCRIPTIONS' });
  });
});

describe('AC9 the subscriptions feed US5 (amounts) and US7 (KPIs)', () => {
  it('gives Luisa her amount to pay and BioGoods its amount to receive, and the K2 average', async () => {
    await luisaSubscribesToBioGoods();
    const manager = await signIn('gestao@porto.example');
    const statements = await manager.post(`/api/subscription-periods/${period}/account-statements`).send();
    expect(statements.status).toBe(201);
    expect(statements.body.coProducers).toEqual([expect.objectContaining({ holder: expect.objectContaining({ name: 'Luisa Marques' }), periodAmount: { cents: 3 * 1650 + 350, currency: 'EUR' } })]);
    expect(statements.body.producers[0].holder.name).toBe('BioGoods');
    const kpis = await manager.get(`/api/subscription-periods/${period}/kpis`);
    expect(kpis.body.averageOverPeriod).toEqual({ subscribed: { cents: 3 * 1650 + 350, currency: 'EUR' }, coProducers: 1, average: { cents: 3 * 1650 + 350, currency: 'EUR' } });
  });
});

// Phase 2 (Bruno, 10/12): paying by card through Stripe Checkout in test mode (a fake Stripe here).
// Luisa's BioGoods subscription (luisaSubscribesToBioGoods): 3 baskets + 1 dozen eggs = 3 × 16,50 + 3,50 = 53,00 €,
// in 3 monthly instalments.
describe('AC10 paying the amount due now by card (Stripe test mode); US5 counts it', () => {
  const pay = async (agent: Awaited<ReturnType<typeof signIn>>, id: string) => {
    const started = await agent.post(`/api/subscriptions/${id}/checkout`).send();
    expect(started.status).toBe(201);
    const sessionId = started.body.checkoutUrl.split('/').pop() as string;
    return { started, sessionId };
  };

  it('in 3 monthly instalments: the first is a third of the total, rounded up', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods(); // option: 3 monthly instalments
    const { started, sessionId } = await pay(luisa, res.body.id);
    expect(started.body.amount).toEqual({ cents: Math.ceil(5300 / 3), currency: 'EUR' });
    expect(sessions.get(sessionId)!.successUrl).toBe(`https://fairamap.test/coproducer/mine?subscription=${res.body.id}&checkout={CHECKOUT_SESSION_ID}`);
  });

  it('records the payment only once Stripe says it is paid, once per session, and shows what is left', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    const early = await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('PAYMENT_NOT_COMPLETED');
    sessions.get(sessionId)!.status = 'paid';
    for (let i = 0; i < 2; i++) {
      const done = await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
      expect(done.status).toBe(201);
    }
    const [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toEqual({
      total: { cents: 5300, currency: 'EUR' },
      paid: { cents: 1767, currency: 'EUR' },
      remaining: { cents: 5300 - 1767, currency: 'EUR' },
      pending: { cents: 0, currency: 'EUR' },
      dueNow: { cents: 1767, currency: 'EUR' },
      nextDueDate: '2027-02-12',
      overdue: { cents: 0, currency: 'EUR' },
      plan: [
        { dueDate: '2027-01-12', amount: { cents: 1767, currency: 'EUR' }, status: 'PAID' },
        { dueDate: '2027-02-12', amount: { cents: 1767, currency: 'EUR' }, status: 'DUE' },
        { dueDate: '2027-03-12', amount: { cents: 1766, currency: 'EUR' }, status: 'DUE' },
      ],
      cardPayments: true,
    });
    const manager = await signIn('gestao@porto.example');
    const statements = await manager.post(`/api/subscription-periods/${period}/account-statements`).send();
    expect(statements.body.coProducers[0]).toMatchObject({ payments: { cents: 1767 }, balance: { cents: 5300 - 1767 } });
  });

  it('upfront: everything that is still due', async () => {
    const luisa = await signIn('luisa@example.org');
    const upfront = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: serrinhaOffer, paymentOptionId: serrinhaOption, lines: [line('simple', oil, dates[1], 2)],
    });
    expect((await pay(luisa, upfront.body.id)).started.body.amount.cents).toBe(2400);
  });

  it('D18 monthly: no instalment is due after the end of the period, so a late start has fewer instalments', () => {
    const s = { total: { cents: 3000, currency: 'EUR' as const }, lines: [{ deliveryDateId: 'd1', value: { cents: 3000, currency: 'EUR' as const } }] };
    const option = { id: 'o', schedule: 'MONTHLY' as const, instalments: 3 };
    const dateOf = () => CalendarDate.parse('2027-02-23', 'date'); // first delivery of this subscription
    const plan = paymentPlan(s as unknown as Parameters<typeof paymentPlan>[0], option, dateOf, CalendarDate.parse('2027-03-31', 'date'));
    expect(plan.map((p) => [p.dueDate.toString(), p.cents])).toEqual([['2027-02-23', 1500], ['2027-03-23', 1500]]);
  });

  it('per delivery: the value of the next delivery not paid yet; nothing once all is paid', () => {
    const value = (deliveryDateId: string, cents: number) => ({ deliveryDateId, value: { cents, currency: 'EUR' as const } });
    const s = { total: { cents: 3700, currency: 'EUR' as const }, lines: [value('d1', 1650), value('d1', 350), value('d2', 1650), value('d3', 50)] };
    const option = { id: 'o', schedule: 'PER_DELIVERY' as const, instalments: 1 };
    const dateOf = (id: string) => CalendarDate.parse({ d1: '2027-01-12', d2: '2027-01-26', d3: '2027-02-09' }[id], 'date');
    const plan = paymentPlan(s as unknown as Parameters<typeof paymentPlan>[0], option, dateOf);
    expect(plan.map((p) => [p.dueDate.toString(), p.cents])).toEqual([['2027-01-12', 2000], ['2027-01-26', 1650], ['2027-02-09', 50]]);
    const due = (paid: number) => planStatus(plan, paid, 0, CalendarDate.parse('2027-01-01', 'today')).dueNow;
    expect([due(0), due(2000), due(3000), due(3650), due(3700)]).toEqual([2000, 1650, 650, 50, 0]);
  });

  it('the plan has due dates: a payment not made by its date is overdue (the day itself is not late yet)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods(); // 3 instalments: 12/01, 12/02, 12/03
    today = CalendarDate.parse('2027-01-12', 'today');
    let [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toMatchObject({ overdue: { cents: 0 }, nextDueDate: '2027-01-12' });
    today = CalendarDate.parse('2027-02-13', 'today');
    [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment.overdue.cents).toBe(1767 * 2);
    expect(mine.payment.plan.map((i: { status: string }) => i.status)).toEqual(['OVERDUE', 'OVERDUE', 'DUE']);
    expect(mine.payment.dueNow.cents).toBe(1767); // "Pay the next" is still one instalment; "Pay everything" covers the rest
  });

  it('pays everything still due at once (scope ALL), whatever the option', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const all = await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send({ scope: 'ALL' });
    expect(all.status).toBe(201);
    expect(all.body.amount.cents).toBe(5300);
    const sessionId = all.body.checkoutUrl.split('/').pop() as string;
    sessions.get(sessionId)!.status = 'paid';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    const [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toMatchObject({ remaining: { cents: 0 }, dueNow: { cents: 0 }, nextDueDate: null });
    expect(mine.payment.plan.every((i: { status: string }) => i.status === 'PAID')).toBe(true);
    expect((await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send({ scope: 'ALL' })).body.error.code).toBe('NOTHING_TO_PAY');
    expect((await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send({ scope: 'HALF' })).status).toBe(422);
  });

  it('refuses a session of another subscription (404), someone else paying (404), and works only with Stripe set up (503)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const ana = await signIn('ana@example.org');
    expect((await ana.post(`/api/subscriptions/${res.body.id}/checkout`).send()).status).toBe(404);
    const otherSession = 'cs_test_unknown';
    expect((await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: otherSession })).status).toBe(404);
    gatewayReady = false;
    const off = await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send();
    expect(off.status).toBe(503);
    expect(off.body.error.code).toBe('PAYMENTS_NOT_CONFIGURED');
  });

  it('a Multibanco reference stays pending (not counted by US5, not asked again) until Stripe says it is paid', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    sessions.get(sessionId)!.status = 'pending';
    expect((await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId })).status).toBe(201);
    let [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toMatchObject({ paid: { cents: 0 }, pending: { cents: 1767 }, dueNow: { cents: 1767 } });
    const manager = await signIn('gestao@porto.example');
    expect((await manager.post(`/api/subscription-periods/${period}/account-statements`).send()).body.coProducers[0].payments.cents).toBe(0);
    sessions.get(sessionId)!.status = 'paid'; // paid at the ATM
    [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toMatchObject({ paid: { cents: 1767 }, pending: { cents: 0 } });
  });

  it('when Stripe does not answer, the subscriptions still load and the reference stays pending', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    sessions.get(sessionId)!.status = 'pending';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    stripeDown = true;
    const mine = await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`);
    expect(mine.status).toBe(200);
    expect(mine.body[0].payment).toMatchObject({ paid: { cents: 0 }, pending: { cents: 1767 } });
    const manager = await signIn('gestao@porto.example');
    expect((await manager.get(`/api/subscription-periods/${period}/subscriptions`)).status).toBe(200);
  });

  it('an expired Multibanco reference is forgotten, so the amount is due again', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    sessions.get(sessionId)!.status = 'pending';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    sessions.get(sessionId)!.status = 'expired';
    const [mine] = (await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`)).body;
    expect(mine.payment).toMatchObject({ paid: { cents: 0 }, pending: { cents: 0 }, dueNow: { cents: 1767 } });
  });

  it('a paid subscription can no longer be cancelled by the co-producer (409 SUBSCRIPTION_PAID)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    sessions.get(sessionId)!.status = 'paid';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    const cancelled = await luisa.delete(`/api/subscriptions/${res.body.id}`);
    expect(cancelled.status).toBe(409);
    expect(cancelled.body.error.code).toBe('SUBSCRIPTION_PAID');
  });

  // Review D1 (Jakub, 12/12): after paying, a change may add but not bring the total below what is paid.
  it('a paid subscription can still change, but not to a total below what is paid (409 TOTAL_BELOW_PAID)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id); // 17,67 €
    sessions.get(sessionId)!.status = 'paid';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    const below = await luisa.put(`/api/subscriptions/${res.body.id}`).send({ paymentOptionId: bioOptions[1].id, lines: [line('composite', basket, dates[0])] });
    expect(below.status).toBe(409); // 16,50 € < 17,67 €
    expect(below.body.error.code).toBe('TOTAL_BELOW_PAID');
    const fine = await luisa.put(`/api/subscriptions/${res.body.id}`).send({ paymentOptionId: bioOptions[1].id, lines: [line('composite', basket, dates[0], 2)] });
    expect(fine.status).toBe(200);
    expect(fine.body.total.cents).toBe(3300);
  });

  it('a pending Multibanco reference counts as paid for that rule', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const { sessionId } = await pay(luisa, res.body.id);
    sessions.get(sessionId)!.status = 'pending';
    await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId });
    const below = await luisa.put(`/api/subscriptions/${res.body.id}`).send({ paymentOptionId: bioOptions[0].id, lines: [line('simple', eggs, dates[0])] });
    expect(below.body.error.code).toBe('TOTAL_BELOW_PAID');
  });

  // Review D12: Stripe refuses a charge under 0,50 €; the app says so before asking Stripe.
  it('refuses to pay less than 0,50 € in the app (409 BELOW_PAYMENT_MINIMUM)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const manager = await signIn('gestao@porto.example');
    await manager.post(`/api/subscription-periods/${period}/subscriptions/${res.body.id}/payments`).send({ amount: { cents: 5260 }, method: 'CASH' });
    for (const scope of ['NEXT', 'ALL']) {
      const started = await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send({ scope });
      expect(started.status).toBe(409);
      expect(started.body.error.code).toBe('BELOW_PAYMENT_MINIMUM');
    }
    expect(sessions.size).toBe(0);
  });
});

// Bruno, 10/12: the AMAP management follows the payments of the period and records those made to the farm outside
// the app (cash, MB WAY to the farmer, bank transfer), so US5 balances stay right.
describe('AC10 the AMAP management follows the payments and records those made outside the app', () => {
  it('lists every subscription of the period with its plan, what is late and its payments, for its managers only', async () => {
    const { res } = await luisaSubscribesToBioGoods();
    today = CalendarDate.parse('2027-01-20', 'today');
    const manager = await signIn('gestao@porto.example');
    const list = await manager.get(`/api/subscription-periods/${period}/subscriptions`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ id: res.body.id, coProducer: { name: 'Luisa Marques' }, producer: { name: 'BioGoods' }, payment: { overdue: { cents: 1767 } }, payments: [] });
    expect((await (await signIn('luisa@example.org')).get(`/api/subscription-periods/${period}/subscriptions`)).status).toBe(403);
    expect((await manager.get('/api/subscription-periods/nope/subscriptions')).status).toBe(404);
  });

  it('records a cash payment (201): it counts as paid, in the plan and in US5', async () => {
    const { res } = await luisaSubscribesToBioGoods();
    const manager = await signIn('gestao@porto.example');
    const url = `/api/subscription-periods/${period}/subscriptions/${res.body.id}/payments`;
    const paid = await manager.post(url).send({ amount: { cents: 1767 }, method: 'CASH', paidOn: '2027-01-01' });
    expect(paid.status).toBe(201);
    expect(paid.body).toMatchObject({ amount: { cents: 1767 }, method: 'CASH', status: 'PAID' });
    const [row] = (await manager.get(`/api/subscription-periods/${period}/subscriptions`)).body;
    expect(row.payment).toMatchObject({ paid: { cents: 1767 }, nextDueDate: '2027-02-12' });
    expect(row.payments).toHaveLength(1);
    const statements = await manager.post(`/api/subscription-periods/${period}/account-statements`).send();
    expect(statements.body.coProducers[0].payments.cents).toBe(1767);
  });

  it.each([
    ['no amount', { method: 'CASH' }, 422, 'INVALID_AMOUNT'],
    ['cents with a fraction', { amount: { cents: 10.5 }, method: 'CASH' }, 422, 'INVALID_AMOUNT'],
    ['STRIPE (only Stripe records those)', { amount: { cents: 100 }, method: 'STRIPE' }, 422, 'INVALID_METHOD'],
    ['a date after today', { amount: { cents: 100 }, method: 'CASH', paidOn: '2027-01-02' }, 422, 'DATE_IN_FUTURE'],
    ['more than what is left', { amount: { cents: 5301 }, method: 'BANK_TRANSFER' }, 409, 'AMOUNT_ABOVE_REMAINING'],
  ])('refuses %s', async (_case, body, status, code) => {
    const { res } = await luisaSubscribesToBioGoods();
    const manager = await signIn('gestao@porto.example');
    const answer = await manager.post(`/api/subscription-periods/${period}/subscriptions/${res.body.id}/payments`).send(body);
    expect(answer.status).toBe(status);
    expect(answer.body.error.code).toBe(code);
  });

  it('only a manager of the AMAP records (403), and only a subscription of that period (404)', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const body = { amount: { cents: 100 }, method: 'CASH' };
    expect((await luisa.post(`/api/subscription-periods/${period}/subscriptions/${res.body.id}/payments`).send(body)).status).toBe(403);
    const manager = await signIn('gestao@porto.example');
    expect((await manager.post(`/api/subscription-periods/${period}/subscriptions/nope/payments`).send(body)).status).toBe(404);
  });
});

// FR-17 (Bruno, 10/12; domain model D17): the period's subscription deadline. Until it, co-producers subscribe,
// change and cancel; after it, nobody does, so the producers can plan the harvest. Today here is 01/01/2027 and the
// first delivery is 12/01/2027.
describe('AC7 subscription deadline of the period (FR-17): no subscribing, changing or cancelling after it', () => {
  const setDeadline = async (date: string | null) =>
    (await signIn('gestao@porto.example')).put(`/api/subscription-periods/${period}/subscription-deadline`).send({ date });

  it('the manager sets it (200) and the co-producers see it with the offers', async () => {
    const res = await setDeadline('2027-01-08');
    expect(res.status).toBe(200);
    expect(res.body.subscriptionDeadline).toBe('2027-01-08');
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.get(`/api/subscription-periods/${period}/period-offers`)).body.subscriptionDeadline).toBe('2027-01-08');
  });

  it('must be before the first delivery (422), only the AMAP management sets it (403), null removes it', async () => {
    expect((await setDeadline('2027-01-12')).body.error.code).toBe('DEADLINE_AFTER_FIRST_DELIVERY');
    expect((await setDeadline('not a date')).status).toBe(422);
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.put(`/api/subscription-periods/${period}/subscription-deadline`).send({ date: '2027-01-08' })).status).toBe(403);
    await setDeadline('2027-01-08');
    const removed = await setDeadline(null);
    expect(removed.status).toBe(200);
    expect(removed.body.subscriptionDeadline).toBeUndefined();
  });

  it('can be given when opening the period; a deadline not before the first delivery leaves the period a draft (422)', async () => {
    const manager = await signIn('gestao@porto.example');
    const autumn = (await manager.post(`/api/amaps/${porto}/subscription-periods`).send({ start: '2027-07-01', end: '2027-12-31' })).body.id;
    await manager.post(`/api/subscription-periods/${autumn}/delivery-dates`).send({ date: '2027-07-13' });
    const refused = await manager.post(`/api/subscription-periods/${autumn}/opening`).send({ subscriptionDeadline: '2027-07-13' });
    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe('DEADLINE_AFTER_FIRST_DELIVERY');
    expect((await manager.get(`/api/subscription-periods/${autumn}`)).body.status).toBe('DRAFT');
    const opened = await manager.post(`/api/subscription-periods/${autumn}/opening`).send({ subscriptionDeadline: '2027-07-06' });
    expect(opened.status).toBe(200);
    const stored = (await manager.get(`/api/subscription-periods/${autumn}`)).body;
    expect(stored).toMatchObject({ status: 'OPEN', subscriptionDeadline: '2027-07-06' });
  });

  it('on the deadline day everything is still allowed; the day after, subscribe, change and cancel answer 409', async () => {
    await setDeadline('2027-01-08');
    today = CalendarDate.parse('2027-01-08', 'today');
    const { luisa, res } = await luisaSubscribesToBioGoods();
    expect(res.status).toBe(201);
    today = CalendarDate.parse('2027-01-09', 'today');
    const late = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: serrinhaOffer, paymentOptionId: serrinhaOption, lines: [line('simple', oil, dates[1])],
    });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('SUBSCRIPTIONS_CLOSED');
    const change = await luisa.put(`/api/subscriptions/${res.body.id}`).send({ paymentOptionId: bioOptions[0].id, lines: [line('composite', basket, dates[1])] });
    expect(change.body.error.code).toBe('SUBSCRIPTIONS_CLOSED');
    expect((await luisa.delete(`/api/subscriptions/${res.body.id}`)).body.error.code).toBe('SUBSCRIPTIONS_CLOSED');
  });
});

describe('T7 review: a co-producer who left still sees and pays what they subscribed, and changes nothing', () => {
  it('sees and pays; cannot subscribe, change, cancel or set exclusions', async () => {
    const { luisa, res } = await luisaSubscribesToBioGoods();
    const luisaId = (await luisa.get('/api/me')).body.person.id;
    const membership = (await access.coProducersOf(porto)).find((c) => c.personId === luisaId)!;
    await access.recordLeaving(porto, membership.id, { leftOn: membership.joinedOn.toString() });

    const me = (await luisa.get('/api/me')).body;
    expect([me.coProducerOf, me.formerCoProducerOf]).toEqual([[], [{ id: porto, name: 'AMAP Porto' }]]);
    const mine = await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`);
    expect(mine.body).toHaveLength(1);
    const started = await luisa.post(`/api/subscriptions/${res.body.id}/checkout`).send();
    expect(started.status).toBe(201);
    const sessionId = started.body.checkoutUrl.split('/').pop() as string;
    sessions.get(sessionId)!.status = 'paid';
    expect((await luisa.post(`/api/subscriptions/${res.body.id}/payments`).send({ checkoutSessionId: sessionId })).status).toBe(201);

    expect((await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({})).status).toBe(403);
    expect((await luisa.put(`/api/subscriptions/${res.body.id}`).send({})).status).toBe(403);
    expect((await luisa.delete(`/api/subscriptions/${res.body.id}`)).status).toBe(403);
  });
});
