import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { activeSupply } from './activeSupply.js';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { BasketCompositionService } from '../src/domain/basketComposition.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DeliveryService } from '../src/domain/delivery.js';
import { CoProducerStayService, coProducerStay, inBaseUnit, ProductKpiService } from '../src/domain/managementKpisSprint2.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { RecordedSubscriptionSource, SubscriptionService } from '../src/domain/subscription.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryBasketCompositionRepository } from '../src/repositories/inMemoryBasketCompositionRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US7 Sprint 2: the KPIs of brief v2 ("peso e valor entregue por produto, tempo médio de permanência dos coprodutores,
// distribuição de vendas (...) por produtor tendo em conta número de entregas"). Each describe is named after its
// acceptance criterion in _bmad-output/implementation-artifacts/us7-kpis-sprint2.md. The provisional assumptions
// Q-US7-1 to Q-US7-5 are those of the story file. Data: the Sprint Review demo (BioGoods and Serrinha, AMAP Porto).

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let today: CalendarDate;
let porto: string;
let period: string;
let dates: string[];
let bioGoods: string;
let serrinha: string;
let ids: Record<string, string>;

const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const productsUrl = () => `/api/subscription-periods/${period}/kpis/products`;
const stayUrl = (amap = porto) => `/api/amaps/${amap}/kpis/co-producer-stay`;
type Row = { product: { name: string }; producer: { name: string }; quantity: { amount: number; unit: string }; simpleOffersValue: { cents: number } };

beforeEach(async () => {
  today = CalendarDate.parse('2027-01-01', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const accessRepository = new InMemoryAccessRepository();
  const compositionRepository = new InMemoryBasketCompositionRepository();
  const catalogue = new CatalogueService(catalogueRepository, offerRepository, (id) => compositionRepository.usesProduct(id));
  const periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const offers = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository, (id) => subscriptionRepository.hasSubscriptions(id));
  access = new AccessService(accessRepository, catalogueRepository, periodRepository, { today: () => today });
  const subscriptions = new SubscriptionService(subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today);
  const compositions = new BasketCompositionService(
    compositionRepository, offerRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository, { send: async () => {} }, () => today,
  );
  const deliveries = new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, (p, per, d) => compositions.keepDelivered(p, per, d));
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions, compositions, deliveries,
    kpis: new ManagementKpiService(periodRepository, new RecordedSubscriptionSource(subscriptionRepository, subscriptions, catalogueRepository)),
    productKpis: new ProductKpiService(periodRepository, subscriptionRepository, catalogueRepository, compositions),
    coProducerStay: new CoProducerStayService(periodRepository, accessRepository, () => today),
  });

  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  const braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeAmapManager(await person('Gestor Braga', 'gestao@braga.example'), braga);
  await access.makeFarmMember(await person('Sofia Araújo', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  // Co-producers with their joining dates (T7): Luisa since 01/10/2026, Ana since 01/12/2026, Rita joined 01/09/2026
  // and left 01/11/2026 (61 days).
  const luisa = await person('Luisa Marques', 'luisa@example.org');
  const ana = await person('Ana Costa', 'ana@example.org');
  const rita = await person('Rita Silva', 'rita@example.org');
  await access.makeCoProducer(luisa, porto, CalendarDate.parse('2026-10-01', 'joinedOn'));
  await access.makeCoProducer(ana, porto, CalendarDate.parse('2026-12-01', 'joinedOn'));
  await access.makeCoProducer(rita, porto, CalendarDate.parse('2026-09-01', 'joinedOn'));

  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const product = async (producer: string, name: string, unit: string) =>
    (await catalogue.createProduct(producer, { name, description: name, photoUrl: PHOTO, typeId: type, unit })).id;
  const potato = await product(bioGoods, 'Batata', 'KG');
  const carrot = await product(bioGoods, 'Cenoura', 'KG');
  const eggProduct = await product(bioGoods, 'Ovos', 'DOZEN');
  const herbs = await product(bioGoods, 'Ervas aromáticas', 'G'); // a product counted in grams
  const olive = await product(serrinha, 'Azeite', 'L');
  const simple = async (producer: string, productId: string, amount: number, unit: string, cents: number) =>
    (await catalogue.createSimpleOffer(producer, { productId, packaging: { amount, unit }, referencePrice: { cents } })).id;
  const eggs = await simple(bioGoods, eggProduct, 1, 'DOZEN', 350);
  const potatoBox = await simple(bioGoods, potato, 500, 'G', 150);
  const herbBunch = await simple(bioGoods, herbs, 100, 'G', 200);
  const oil = await simple(serrinha, olive, 0.75, 'L', 1200);
  const basket = (await catalogue.createBasket(bioGoods, {
    name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 },
    composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
  })).id;

  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26', '2027-02-09']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period);
  const bio = await offers.create(bioGoods, {
    periodId: period,
    lines: [
      { offerKind: 'composite', offerId: basket, deliveryDateIds: [dates[0], dates[1]] },
      { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] },
      { offerKind: 'simple', offerId: potatoBox, deliveryDateIds: [dates[1]] },
      { offerKind: 'simple', offerId: herbBunch, deliveryDateIds: [dates[0], dates[1]] },
    ],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  });
  const serr = await offers.create(serrinha, { periodId: period, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[0], dates[2]] }], paymentOptions: [{ schedule: 'UPFRONT' }] });

  // Luisa: 2 baskets on 12/01, 1 on 26/01, 3 dozen eggs on 12/01, 2 boxes of potatoes on 26/01, herbs on both dates;
  // Ana: 1 basket on 12/01 and on 26/01 (recorded as not delivered: 0), and Serrinha oil on 12/01 and 09/02.
  const b = (d: number, quantity = 1) => ({ offerKind: 'composite', offerId: basket, deliveryDateId: dates[d], quantity });
  const s = (offerId: string, d: number, quantity = 1) => ({ offerKind: 'simple', offerId, deliveryDateId: dates[d], quantity });
  const luisaBio = (await subscriptions.subscribe(luisa, period, {
    periodOfferId: bio.id, paymentOptionId: bio.paymentOptions[0].id,
    lines: [b(0, 2), b(1), s(eggs, 0, 3), s(potatoBox, 1, 2), s(herbBunch, 0), s(herbBunch, 1)],
  })).id;
  const anaBio = (await subscriptions.subscribe(ana, period, { periodOfferId: bio.id, paymentOptionId: bio.paymentOptions[0].id, lines: [b(0), b(1)] })).id;
  const anaSerr = (await subscriptions.subscribe(ana, period, {
    periodOfferId: serr.id, paymentOptionId: serr.paymentOptions[0].id, lines: [s(oil, 0), s(oil, 2)],
  })).id;
  ids = { potato, carrot, eggs, potatoBox, herbBunch, oil, basket, luisaBio, anaBio, anaSerr };

  // US8: the basket of 12/01 has its own composition (1.5 kg potatoes, 1 kg carrots); 26/01 uses the catalogue one.
  await compositions.define(bioGoods, bio.id, basket, dates[0], {
    lines: [{ productId: potato, quantity: { amount: 1.5, unit: 'KG' } }, { productId: carrot, quantity: { amount: 1, unit: 'KG' } }],
  });
  // US6: 12/01 recorded by both farms (Luisa got 2 dozen eggs, 1 missing); 26/01 recorded by BioGoods; 09/02 not yet.
  const line = (subscriptionId: string, offerKind: string, offerId: string, deliveredQuantity: number) => ({ subscriptionId, offerKind, offerId, deliveredQuantity });
  await deliveries.record(bioGoods, period, dates[0], {
    lines: [line(luisaBio, 'composite', basket, 2), line(luisaBio, 'simple', eggs, 2), line(luisaBio, 'simple', herbBunch, 1), line(anaBio, 'composite', basket, 1)],
  });
  await deliveries.record(bioGoods, period, dates[1], {
    lines: [line(luisaBio, 'composite', basket, 1), line(luisaBio, 'simple', potatoBox, 2), line(luisaBio, 'simple', herbBunch, 1), line(anaBio, 'composite', basket, 0)],
  });
  await deliveries.record(serrinha, period, dates[0], { lines: [line(anaSerr, 'simple', oil, 1)] });
  // Rita left on 01/11/2026 (T7, AC7).
  const ritaCp = (await access.coProducersOf(porto)).find((c) => c.personId === rita)!.id;
  await access.recordLeaving(porto, ritaCp, { leftOn: '2026-11-01' });
});

describe('AC-K6a quantity delivered per Product in the period, adding simple offers and basket contents', () => {
  it('breaks the baskets into products with the composition of each date and adds the simple offers, in kg for weights', async () => {
    const res = await (await signIn('gestao@porto.example')).get(productsUrl());
    expect(res.status).toBe(200);
    expect(res.body.products.map((r: Row) => [r.producer.name, r.product.name, r.quantity])).toEqual([
      // potatoes: 12/01 3 baskets × 1.5 kg; 26/01 1 basket × 2 kg (catalogue) + 2 boxes × 500 g = 4.5 + 2 + 1
      ['BioGoods', 'Batata', { amount: 7.5, unit: 'KG' }],
      ['BioGoods', 'Cenoura', { amount: 3, unit: 'KG' }],
      // a product counted in grams is shown in kilos (Q-US7-1): 2 bunches × 100 g
      ['BioGoods', 'Ervas aromáticas', { amount: 0.2, unit: 'KG' }],
      // not a weight: its own unit (Q-US7-1)
      ['BioGoods', 'Ovos', { amount: 2, unit: 'DOZEN' }],
      // 09/02 not recorded yet: only the bottle of 12/01
      ['Quinta da Serrinha', 'Azeite', { amount: 0.75, unit: 'L' }],
    ]);
  });

  it('grams add up as kilos; other units stay as they are (Q-US7-1)', () => {
    expect(inBaseUnit({ amount: 250, unit: 'G' })).toEqual({ amount: 0.25, unit: 'KG' });
    expect(inBaseUnit({ amount: 750, unit: 'ML' })).toEqual({ amount: 750, unit: 'ML' });
    expect(inBaseUnit({ amount: 3, unit: 'BUNCH' })).toEqual({ amount: 3, unit: 'BUNCH' });
  });

  it('answers 404 for an unknown period', async () => {
    const manager = await signIn('gestao@porto.example');
    expect((await manager.get('/api/subscription-periods/nope/kpis/products')).status).toBe(404);
  });
});

describe('AC-K6b value delivered per Product through simple offers (baskets as one line with their own value)', () => {
  it('values the simple offers delivered on their product, and each basket on its own line', async () => {
    const res = await (await signIn('gestao@porto.example')).get(productsUrl());
    expect(res.body.products.map((r: Row) => [r.product.name, r.simpleOffersValue.cents])).toEqual([
      ['Batata', 2 * 150], // only the two 500 g boxes; the potatoes inside baskets have no value of their own (Q-US7-2)
      ['Cenoura', 0],
      ['Ervas aromáticas', 2 * 200],
      ['Ovos', 2 * 350],
      ['Azeite', 1200],
    ]);
    expect(res.body.baskets).toEqual([
      // 5 subscribed, 4 delivered: Ana's basket of 26/01 was recorded as 0, so it does not count
      { basket: { id: ids.basket, name: 'Cabaz da quinta' }, producer: { id: bioGoods, name: 'BioGoods' }, delivered: 4, value: { cents: 4 * 1650, currency: 'EUR' } },
    ]);
  });
});

describe('AC-K7 average time the AMAP co-producers have stayed, and how many were counted', () => {
  it('counts from joining to leaving, or to today, for current and past co-producers', async () => {
    const res = await (await signIn('gestao@porto.example')).get(stayUrl());
    expect(res.status).toBe(200);
    // Luisa 01/10/2026 → 01/01/2027 = 92 days; Ana 01/12 → 01/01 = 31; Rita 01/09 → 01/11 = 61. (92 + 31 + 61) ÷ 3
    expect(res.body).toEqual({ coProducers: 3, current: 2, left: 1, averageDays: 61.3 });
  });

  it('has no average for an AMAP without co-producers, for the manager of that AMAP', async () => {
    expect(coProducerStay([], today)).toEqual({ coProducers: 0, current: 0, left: 0, averageDays: null });
    const braga = await signIn('gestao@braga.example');
    const bragaId = (await braga.get('/api/me')).body.managedAmaps[0].id;
    expect((await braga.get(stayUrl(bragaId))).body).toEqual({ coProducers: 0, current: 0, left: 0, averageDays: null });
  });

  it('is 404 for an unknown AMAP (over HTTP the access rule answers 403 first)', async () => {
    const service = new CoProducerStayService({ findAmap: async () => undefined }, { listCoProducers: async () => [] }, () => today);
    await expect(service.forAmap('nope')).rejects.toMatchObject({ status: 404 });
  });
});

describe('AC-K8 sales per producer: value, share of the total and value per delivery', () => {
  it('uses the subscribed value (Q-US7-5) and the producer deliveries in the period (Q-US7-4)', async () => {
    const res = await (await signIn('gestao@porto.example')).get(`/api/subscription-periods/${period}/kpis`);
    expect(res.status).toBe(200);
    // BioGoods: 5 baskets × 16.50 + 3 × 3.50 + 2 × 1.50 + 2 × 2.00 = 82.50 + 10.5 + 3 + 4 = 100.00 €, on 12/01 and 26/01;
    // Serrinha: 2 × 12.00 = 24.00 €, on 12/01 and 09/02 (not delivered yet, but subscribed). Total 124.00 €.
    expect(res.body.salesTotal).toEqual({ cents: 12400, currency: 'EUR' });
    expect(res.body.salesByProducer).toEqual([
      { producer: { id: bioGoods, name: 'BioGoods' }, sales: { cents: 10000, currency: 'EUR' }, sharePercent: 80.6, deliveries: 2, salesPerDelivery: { cents: 5000, currency: 'EUR' } },
      { producer: { id: serrinha, name: 'Quinta da Serrinha' }, sales: { cents: 2400, currency: 'EUR' }, sharePercent: 19.4, deliveries: 2, salesPerDelivery: { cents: 1200, currency: 'EUR' } },
    ]);
  });
});

describe('AC-K9 only a manager of the AMAP reads these KPIs', () => {
  it('refuses another AMAP manager, a farm and a co-producer (403), and no session (401)', async () => {
    for (const email of ['gestao@braga.example', 'sofia@biogoods.example', 'luisa@example.org']) {
      const agent = await signIn(email);
      expect((await agent.get(productsUrl())).status).toBe(403);
      expect((await agent.get(stayUrl())).status).toBe(403);
      expect((await agent.get(`/api/subscription-periods/${period}/kpis`)).status).toBe(403);
    }
    expect((await request(app).get(productsUrl())).status).toBe(401);
    expect((await request(app).get(stayUrl())).status).toBe(401);
    expect((await request(app).get(`/api/subscription-periods/${period}/kpis`)).status).toBe(401);
  });
});
