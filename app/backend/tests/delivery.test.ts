import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { activeSupply } from './activeSupply.js';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { AccountStatementService } from '../src/domain/accountStatement.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DeliveryService } from '../src/domain/delivery.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { RecordedSubscriptionSource, SubscriptionService } from '../src/domain/subscription.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPaymentRepository } from '../src/repositories/inMemoryPaymentRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US6 – Delivery Registration: "Como Produtor quero registar as entregas de produtos, podendo alterar as quantidades
// face ao subscrito (alterações positivas e negativas)."
// Each describe is named after its acceptance criterion: _bmad-output/implementation-artifacts/us6-delivery-registration.md
// Data: the Sprint Review demo (plan 2.2, steps 5 to 9). Real sign-in (task T6): Sofia records BioGoods' deliveries.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let deliveryToday: CalendarDate; // the day the delivery service believes it is
let access: AccessService;
let accessRepository: InMemoryAccessRepository;
let periods: SubscriptionPeriodService;
let porto: string;
let period: string; // open, dates 12/01, 26/01, 09/02 2027
let dates: string[];
let bioGoods: string;
let serrinha: string;
let basket: string; // BioGoods farm basket, 16,50 €
let eggs: string; // BioGoods eggs, dozen, 3,50 €
let oil: string; // Serrinha olive oil 0.75 L, 12,00 €
let luisaBio: string; // Luisa's BioGoods subscription
let anaBio: string; // Ana's BioGoods subscription

async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
const url = (producerId: string, dateId?: string) =>
  `/api/producers/${producerId}/subscription-periods/${period}/deliveries${dateId ? `/${dateId}` : ''}`;
const line = (subscriptionId: string, offerKind: string, offerId: string, deliveredQuantity: unknown) => ({ subscriptionId, offerKind, offerId, deliveredQuantity });
// Demo step 9: on 12/01 Luisa gets 0 eggs instead of 1 (missing, 06/10); baskets as subscribed.
const demoDelivery = () => [line(luisaBio, 'composite', basket, 1), line(luisaBio, 'simple', eggs, 0), line(anaBio, 'composite', basket, 1)];

beforeEach(async () => {
  deliveryToday = CalendarDate.parse('2027-12-31', 'today'); // after every date: recording is allowed
  const today = CalendarDate.parse('2027-01-01', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const paymentRepository = new InMemoryPaymentRepository();
  accessRepository = new InMemoryAccessRepository();
  const catalogue = new CatalogueService(catalogueRepository, offerRepository);
  periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const offers = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository, (id) => subscriptionRepository.hasSubscriptions(id));
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  const subscriptions = new SubscriptionService(subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today);
  const source = new RecordedSubscriptionSource(subscriptionRepository, subscriptions, catalogueRepository, paymentRepository);
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions,
    accounts: new AccountStatementService(periodRepository, source, new InMemoryAccountStatementRepository()),
    kpis: new ManagementKpiService(periodRepository, source),
    deliveries: new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, undefined, () => deliveryToday),
  });

  // AMAP Porto, its manager, two farms that supply it and two co-producers (demo steps 1 to 4).
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeFarmMember(await person('Sofia Araújo', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  await access.makeFarmMember(await person('Daniel Martins', 'daniel@serrinha.example'), serrinha, [(await access.farmManagementRole(serrinha)).id]);
  // A BioGoods worker who prepares the offer but does not record deliveries (FarmRole without DELIVERIES, D6).
  const offerOnly = await accessRepository.addFarmRole({ id: 'role-offer', producerId: bioGoods, name: 'Oferta', permissions: ['OFFER'] });
  await access.makeFarmMember(await person('Rita Oferta', 'rita@biogoods.example'), bioGoods, [offerOnly.id]);
  const luisa = await person('Luisa Marques', 'luisa@example.org');
  const ana = await person('Ana Costa', 'ana@example.org');
  await access.makeCoProducer(luisa, porto);
  await access.makeCoProducer(ana, porto);

  // Catalogues (US1)
  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const potato = (await catalogue.createProduct(bioGoods, { name: 'Potato', description: 'Waxy', photoUrl: PHOTO, typeId: type, unit: 'KG' })).id;
  const egg = (await catalogue.createProduct(bioGoods, { name: 'Eggs', description: 'Free range', photoUrl: PHOTO, typeId: type, unit: 'DOZEN' })).id;
  eggs = (await catalogue.createSimpleOffer(bioGoods, { productId: egg, packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350 } })).id;
  basket = (await catalogue.createBasket(bioGoods, {
    name: 'Farm basket', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 },
    composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
  })).id;
  const olive = (await catalogue.createProduct(serrinha, { name: 'Olive oil', description: 'Extra virgin', photoUrl: PHOTO, typeId: type, unit: 'L' })).id;
  oil = (await catalogue.createSimpleOffer(serrinha, { productId: olive, packaging: { amount: 0.75, unit: 'L' }, referencePrice: { cents: 1200 } })).id;

  // Open period (US2) and the two offers (US3)
  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26', '2027-02-09']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period);
  const bio = await offers.create(bioGoods, {
    periodId: period,
    lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: dates }, { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] }],
    paymentOptions: [{ schedule: 'MONTHLY', instalments: 6 }],
  });
  const serr = await offers.create(serrinha, {
    periodId: period, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[1]] }], paymentOptions: [{ schedule: 'UPFRONT' }],
  });

  // Subscriptions (US4), demo steps 7 and 8.
  const b = (d: number) => ({ offerKind: 'composite', offerId: basket, deliveryDateId: dates[d], quantity: 1 });
  luisaBio = (await subscriptions.subscribe(luisa, period, {
    periodOfferId: bio.id, paymentOptionId: bio.paymentOptions[0].id,
    lines: [b(0), b(1), b(2), { offerKind: 'simple', offerId: eggs, deliveryDateId: dates[0], quantity: 1 }],
  })).id;
  await subscriptions.subscribe(luisa, period, {
    periodOfferId: serr.id, paymentOptionId: serr.paymentOptions[0].id, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateId: dates[1], quantity: 1 }],
  });
  anaBio = (await subscriptions.subscribe(ana, period, { periodOfferId: bio.id, paymentOptionId: bio.paymentOptions[0].id, lines: [b(0), b(1)] })).id;
});

describe('AC1 the producer sees its deliveries of the period and, for each one, what every co-producer subscribed', () => {
  it('lists one delivery per date with subscriptions to the farm, none recorded yet', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.get(url(bioGoods));
    expect(res.status).toBe(200);
    expect(res.body.deliveries).toEqual([
      { deliveryDate: { id: dates[0], date: '2027-01-12' }, coProducers: 2, subscribed: 3, delivered: null, changedLines: 0, recorded: false, recordable: true },
      { deliveryDate: { id: dates[1], date: '2027-01-26' }, coProducers: 2, subscribed: 2, delivered: null, changedLines: 0, recorded: false, recordable: true },
      { deliveryDate: { id: dates[2], date: '2027-02-09' }, coProducers: 1, subscribed: 1, delivered: null, changedLines: 0, recorded: false, recordable: true },
    ]);
  });

  it('shows one delivery: each co-producer line with item, subscribed quantity and no delivered quantity yet', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.get(url(bioGoods, dates[0]));
    expect(res.status).toBe(200);
    expect(res.body.recorded).toBe(false);
    expect(res.body.lines.map((l: { coProducer: { name: string }; name: string; subscribedQuantity: number; deliveredQuantity: unknown }) =>
      [l.coProducer.name, l.name, l.subscribedQuantity, l.deliveredQuantity])).toEqual([
      ['Ana Costa', 'Farm basket', 1, null],
      ['Luisa Marques', 'Eggs', 1, null],
      ['Luisa Marques', 'Farm basket', 1, null],
    ]);
    expect(res.body.lines[1].packaging).toEqual({ amount: 1, unit: 'DOZEN' });
  });

  it("does not show another farm's subscriptions; a date with none for this farm is 404", async () => {
    const daniel = await signIn('daniel@serrinha.example');
    const list = await daniel.get(url(serrinha));
    expect(list.body.deliveries.map((d: { deliveryDate: { date: string } }) => d.deliveryDate.date)).toEqual(['2027-01-26']);
    const one = await daniel.get(url(serrinha, dates[1]));
    expect(one.body.lines.map((l: { name: string }) => l.name)).toEqual(['Olive oil']);
    expect((await daniel.get(url(serrinha, dates[0]))).status).toBe(404);
  });
});

describe('AC2 the producer records the delivery: the delivered quantity of every line, and can correct it', () => {
  it('saves the delivered quantities next to the subscribed ones (200) and marks the delivery recorded', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() });
    expect(res.status).toBe(200);
    expect(res.body.recorded).toBe(true);
    const eggsLine = res.body.lines.find((l: { name: string }) => l.name === 'Eggs');
    expect([eggsLine.subscribedQuantity, eggsLine.deliveredQuantity]).toEqual([1, 0]);
    const list = await sofia.get(url(bioGoods));
    expect(list.body.deliveries[0]).toEqual(expect.objectContaining({ delivered: 2, changedLines: 1, recorded: true }));
    expect(list.body.deliveries[1].recorded).toBe(false); // the other dates are not touched
  });

  it('corrects a recorded delivery by sending it again (PUT is idempotent)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() });
    const again = await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() });
    expect(again.status).toBe(200);
    const corrected = await sofia.put(url(bioGoods, dates[0])).send({
      lines: [line(luisaBio, 'composite', basket, 1), line(luisaBio, 'simple', eggs, 1), line(anaBio, 'composite', basket, 1)],
    });
    expect(corrected.body.lines.every((l: { deliveredQuantity: number }) => l.deliveredQuantity === 1)).toBe(true);
  });

  it('refuses a delivery with lines missing (422 INCOMPLETE_DELIVERY), so nothing is half recorded', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery().slice(0, 2) });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INCOMPLETE_DELIVERY');
    expect((await sofia.get(url(bioGoods, dates[0]))).body.recorded).toBe(false);
  });
});

describe('AC3 quantities can go up or down with no limit; only whole numbers from 0', () => {
  it('accepts more than subscribed and 0 (missing)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.put(url(bioGoods, dates[0])).send({
      lines: [line(luisaBio, 'composite', basket, 3), line(luisaBio, 'simple', eggs, 0), line(anaBio, 'composite', basket, 1)],
    });
    expect(res.status).toBe(200);
    expect(res.body.lines.map((l: { deliveredQuantity: number }) => l.deliveredQuantity)).toEqual([1, 0, 3]);
  });

  it.each<[string, unknown, string]>([
    ['a negative quantity', -1, 'INVALID_QUANTITY'],
    ['a decimal quantity', 1.5, 'INVALID_QUANTITY'],
    ['a quantity as text', '1', 'INVALID_QUANTITY'],
    ['no quantity', undefined, 'INVALID_QUANTITY'],
  ])('refuses %s (422)', async (_what, quantity, code) => {
    const sofia = await signIn('sofia@biogoods.example');
    const lines = demoDelivery();
    lines[0] = line(luisaBio, 'composite', basket, quantity);
    const res = await sofia.put(url(bioGoods, dates[0])).send({ lines });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe(code);
  });

  it('refuses a line that is not in this delivery, a repeated line and a body without lines (422)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const other = await sofia.put(url(bioGoods, dates[0])).send({ lines: [...demoDelivery(), line(luisaBio, 'simple', oil, 1)] });
    expect(other.body.error.code).toBe('NOT_IN_DELIVERY');
    const twice = await sofia.put(url(bioGoods, dates[0])).send({ lines: [...demoDelivery(), line(anaBio, 'composite', basket, 2)] });
    expect(twice.body.error.code).toBe('DUPLICATE_LINE');
    const none = await sofia.put(url(bioGoods, dates[0])).send({});
    expect([none.status, none.body.error.code]).toEqual([422, 'INVALID_FIELD']);
  });
});

describe('AC4 the delivered quantities do not change the amounts (US5) and feed K1 (US7)', () => {
  it('keeps the subscribed value and the amounts to pay; K1 shows the delivered value, K2 the subscribed one', async () => {
    const manager = await signIn('gestao@porto.example');
    const before = await manager.post(`/api/subscription-periods/${period}/account-statements`).send();
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() })).status).toBe(200);

    const after = await manager.post(`/api/subscription-periods/${period}/account-statements`).send();
    const amounts = (r: typeof before) => r.body.coProducers.map((c: { holder: { name: string }; periodAmount: unknown }) => [c.holder.name, c.periodAmount]);
    expect(amounts(after)).toEqual(amounts(before)); // risk sharing (plan Q3): eggs not delivered, still paid

    const kpis = await manager.get(`/api/subscription-periods/${period}/kpis`);
    const bio = kpis.body.deliveredByProducer.find((p: { producer: { name: string } }) => p.producer.name === 'BioGoods');
    expect(bio.byDelivery[0]).toEqual(expect.objectContaining({ delivered: { cents: 2 * 1650, currency: 'EUR' }, recorded: true }));
    expect(bio.byDelivery[1].recorded).toBe(false);
    expect(kpis.body.averageByDelivery[0].subscribed).toEqual({ cents: 2 * 1650 + 350, currency: 'EUR' });
  });
});

describe('AC5 only the farm people with DELIVERIES record and read the farm deliveries', () => {
  it('refuses another farm, a farm member without DELIVERIES, the manager, a co-producer (403) and no session (401)', async () => {
    for (const email of ['daniel@serrinha.example', 'rita@biogoods.example', 'gestao@porto.example', 'luisa@example.org']) {
      const agent = await signIn(email);
      expect((await agent.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() })).status).toBe(403);
      expect((await agent.get(url(bioGoods, dates[0]))).status).toBe(403);
      expect((await agent.get(url(bioGoods))).status).toBe(403);
    }
    expect((await request(app).get(url(bioGoods))).status).toBe(401);
  });

  it('answers 404 for an unknown period or delivery date, and 409 for a period that is not open', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.get(`/api/producers/${bioGoods}/subscription-periods/nope/deliveries`)).status).toBe(404);
    expect((await sofia.get(url(bioGoods, 'nope'))).status).toBe(404);
    const draft = (await periods.createPeriod(porto, { start: '2027-07-01', end: '2027-12-31' })).id;
    const date = (await periods.addDeliveryDate(draft, { date: '2027-07-13' })).id;
    const res = await sofia.put(`/api/producers/${bioGoods}/subscription-periods/${draft}/deliveries/${date}`).send({ lines: [] });
    expect([res.status, res.body.error.code]).toEqual([409, 'PERIOD_NOT_OPEN']);
  });
});

describe('B-22: a delivery is recorded on its date or after it', () => {
  it('refuses a delivery of a later day (409 DELIVERY_NOT_YET) and says which dates can be recorded', async () => {
    deliveryToday = CalendarDate.parse('2027-01-12', 'today'); // the first delivery date
    const sofia = await signIn('sofia@biogoods.example');
    const list = await sofia.get(url(bioGoods));
    expect(list.body.deliveries.map((d: { recordable: boolean }) => d.recordable)).toEqual([true, false, false].slice(0, list.body.deliveries.length));
    const later = await sofia.put(url(bioGoods, dates[1])).send({ lines: [] });
    expect(later.status).toBe(409);
    expect(later.body.error.code).toBe('DELIVERY_NOT_YET');
    expect((await sofia.put(url(bioGoods, dates[0])).send({ lines: demoDelivery() })).status).toBe(200);
  });
});

describe('US3: an offer with subscriptions says it is locked', () => {
  it('GET answers locked: true, so the screen shows it read-only', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const offers = await sofia.get(`/api/producers/${bioGoods}/period-offers?periodId=${period}`);
    expect(offers.status).toBe(200);
    expect(offers.body[0].locked).toBe(true);
  });
});
