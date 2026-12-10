import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { AccountStatementService } from '../src/domain/accountStatement.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { RecordedSubscriptionSource, SubscriptionService } from '../src/domain/subscription.js';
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
let bioOfferService: PeriodOfferService;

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
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  const subscriptions = new SubscriptionService(
    subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today,
  );
  const source = new RecordedSubscriptionSource(subscriptionRepository, subscriptions, catalogueRepository);
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: bioOfferService, subscriptions,
    accounts: new AccountStatementService(periodRepository, source, new InMemoryAccountStatementRepository()),
    kpis: new ManagementKpiService(periodRepository, source),
  });

  // AMAP Porto with two farms that supply it, a manager and two co-producers; AMAP Braga with its own co-producer.
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  const braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  const serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await supplies.setSupply(porto, bioGoods, { active: true });
  await supplies.setSupply(porto, serrinha, { active: true });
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
      expect.objectContaining({ offerKind: 'composite', name: 'Farm basket', referencePrice: { cents: 1650, currency: 'EUR' }, deliveryDateIds: dates }),
      expect.objectContaining({ offerKind: 'simple', name: 'Eggs (1 DOZEN)', referencePrice: { cents: 350, currency: 'EUR' }, deliveryDateIds: [dates[0]] }),
    ]);
    expect(bio.paymentOptions.map((o: { schedule: string }) => o.schedule)).toEqual(['UPFRONT', 'MONTHLY']);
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
