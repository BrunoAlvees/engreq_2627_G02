import request from 'supertest';
import { activeSupply } from './activeSupply.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { BasketCompositionService } from '../src/domain/basketComposition.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DeliveryService } from '../src/domain/delivery.js';
import { ExclusionService } from '../src/domain/exclusion.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionService } from '../src/domain/subscription.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryBasketCompositionRepository } from '../src/repositories/inMemoryBasketCompositionRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryExclusionRepository } from '../src/repositories/inMemoryExclusionRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US9 – "Como coprodutor quero poder definir quais os produtos que prefiro não receber num determinado tipo de cabaz e
// os quais os produtos que podem ser usados como substituição."
// Each describe is named after its acceptance criterion: _bmad-output/implementation-artifacts/us9-preferences-substitutions.md
// Data: as in US8. BioGoods' farm basket (2 kg of potatoes in the catalogue); Luisa and Ana subscribe to it.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let catalogue: CatalogueService;
let period: string; // open, dates 12/01, 26/01 2027
let dates: string[];
let bioGoods: string;
let serrinha: string;
let basket: string;
let bioOffer: string;
let potato: string;
let carrot: string;
let onion: string;
let pumpkin: string;
let olive: string; // a Serrinha product
let luisaBio: string;
let anaBio: string;
let ritaSerr: string; // Rita subscribes only to Serrinha's oil

async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
const mine = (subscription: string, b = basket) => `/api/subscriptions/${subscription}/exclusions/${b}`;
const ofOffer = () => `/api/producers/${bioGoods}/period-offers/${bioOffer}/exclusions`;
const ofDelivery = (d: number) => `/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/${dates[d]}/exclusions`;
const compositionOf = (d: number) => `/api/producers/${bioGoods}/period-offers/${bioOffer}/basket-compositions/${basket}/${dates[d]}`;
const kg = (productId: string, amount: number) => ({ productId, quantity: { amount, unit: 'KG' } });

beforeEach(async () => {
  const today = CalendarDate.parse('2027-01-01', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const accessRepository = new InMemoryAccessRepository();
  const compositionRepository = new InMemoryBasketCompositionRepository();
  catalogue = new CatalogueService(catalogueRepository, offerRepository, (id) => compositionRepository.usesProduct(id));
  const periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const offers = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository, (id) => subscriptionRepository.hasSubscriptions(id));
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  const subscriptions = new SubscriptionService(subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today);
  const compositions = new BasketCompositionService(
    compositionRepository, offerRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository, { send: async () => {} }, () => today,
  );
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions, compositions,
    exclusions: new ExclusionService(new InMemoryExclusionRepository(), catalogueRepository, compositions, periodRepository, subscriptionRepository),
    deliveries: new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository),
  });

  const porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeFarmMember(await person('Sofia Araújo', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  await access.makeFarmMember(await person('Daniel Martins', 'daniel@serrinha.example'), serrinha, [(await access.farmManagementRole(serrinha)).id]);
  // Rui records BioGoods' deliveries but does not prepare the offer; Tiago works at BioGoods only on the catalogue.
  const deliveriesOnly = await accessRepository.addFarmRole({ id: 'role-del', producerId: bioGoods, name: 'Entregas', permissions: ['DELIVERIES'] });
  await access.makeFarmMember(await person('Rui Entregas', 'rui@biogoods.example'), bioGoods, [deliveriesOnly.id]);
  const catalogueOnly = await accessRepository.addFarmRole({ id: 'role-cat', producerId: bioGoods, name: 'Catálogo', permissions: ['CATALOGUE'] });
  await access.makeFarmMember(await person('Tiago Catálogo', 'tiago@biogoods.example'), bioGoods, [catalogueOnly.id]);
  await access.makeAmapManager(await person('Marta Gestora', 'marta@amap.example'), porto);
  const luisa = await person('Luisa Marques', 'luisa@example.org');
  const ana = await person('Ana Costa', 'ana@example.org');
  const rita = await person('Rita Silva', 'rita@example.org');
  for (const p of [luisa, ana, rita]) await access.makeCoProducer(p, porto);

  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const product = async (producer: string, name: string, unit: string) =>
    (await catalogue.createProduct(producer, { name, description: name, photoUrl: PHOTO, typeId: type, unit })).id;
  potato = await product(bioGoods, 'Batata', 'KG');
  carrot = await product(bioGoods, 'Cenoura', 'KG');
  onion = await product(bioGoods, 'Cebola', 'KG');
  pumpkin = await product(bioGoods, 'Abóbora', 'KG');
  olive = await product(serrinha, 'Azeite', 'L');
  basket = (await catalogue.createBasket(bioGoods, {
    name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 }, composition: [kg(potato, 2), kg(onion, 1)],
  })).id;
  const oil = (await catalogue.createSimpleOffer(serrinha, { productId: olive, packaging: { amount: 0.75, unit: 'L' }, referencePrice: { cents: 1200 } })).id;

  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period);
  const bio = await offers.create(bioGoods, {
    periodId: period, lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: [dates[0], dates[1]] }], paymentOptions: [{ schedule: 'UPFRONT' }],
  });
  bioOffer = bio.id;
  const serr = await offers.create(serrinha, { periodId: period, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[0]] }], paymentOptions: [{ schedule: 'UPFRONT' }] });

  // Luisa: the basket on both dates; Ana: only on 26/01; Rita only Serrinha's oil.
  const b = (d: number) => ({ offerKind: 'composite', offerId: basket, deliveryDateId: dates[d], quantity: 1 });
  const pay = bio.paymentOptions[0].id;
  luisaBio = (await subscriptions.subscribe(luisa, period, { periodOfferId: bioOffer, paymentOptionId: pay, lines: [b(0), b(1)] })).id;
  anaBio = (await subscriptions.subscribe(ana, period, { periodOfferId: bioOffer, paymentOptionId: pay, lines: [b(1)] })).id;
  ritaSerr = (await subscriptions.subscribe(rita, period, {
    periodOfferId: serr.id, paymentOptionId: serr.paymentOptions[0].id, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateId: dates[0], quantity: 1 }],
  })).id;
});

describe('AC1 the co-producer marks products of the farm they prefer not to receive in a basket they subscribed to', () => {
  it('lists the basket of the subscription with the farm products to choose from, and saves the products marked (200)', async () => {
    const luisa = await signIn('luisa@example.org');
    const empty = await luisa.get(`/api/subscriptions/${luisaBio}/exclusions`);
    expect(empty.status).toBe(200);
    expect(empty.body.baskets).toEqual([{
      basket: { id: basket, name: 'Cabaz da quinta' },
      products: [{ id: pumpkin, name: 'Abóbora' }, { id: potato, name: 'Batata' }, { id: onion, name: 'Cebola' }, { id: carrot, name: 'Cenoura' }],
      exclusions: [],
    }]);
    const res = await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    expect(res.status).toBe(200);
    expect(res.body.exclusions).toEqual([{ product: { id: onion, name: 'Cebola' }, substitutes: [] }]);
    expect((await luisa.get(`/api/subscriptions/${luisaBio}/exclusions`)).body.baskets[0].exclusions).toHaveLength(1);
  });

  it('refuses a product of another farm, a repeated product or a body without a list (422)', async () => {
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: olive }] })).body.error.code).toBe('UNKNOWN_PRODUCT');
    expect((await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion }, { productId: onion }] })).body.error.code).toBe('DUPLICATE_PRODUCT');
    const bad = await luisa.put(mine(luisaBio)).send({});
    expect([bad.status, bad.body.error.code]).toEqual([422, 'INVALID_FIELD']);
  });

  it('answers 404 for a basket that is not in the subscription', async () => {
    const rita = await signIn('rita@example.org');
    expect((await rita.put(mine(ritaSerr)).send({ exclusions: [{ productId: onion }] })).status).toBe(404);
    expect((await rita.get(`/api/subscriptions/${ritaSerr}/exclusions`)).body.baskets).toEqual([]);
  });
});

describe('AC2 for each product marked, the co-producer may choose substitutes of the same farm', () => {
  it('saves one or more substitutes per product, in the order chosen', async () => {
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion, substituteProductIds: [carrot, pumpkin] }] });
    expect(res.body.exclusions).toEqual([{ product: { id: onion, name: 'Cebola' }, substitutes: [{ id: carrot, name: 'Cenoura' }, { id: pumpkin, name: 'Abóbora' }] }]);
  });

  it('refuses a substitute of another farm, the product itself, a repeated one or one also marked as not wanted (422)', async () => {
    const luisa = await signIn('luisa@example.org');
    const put = (exclusions: unknown) => luisa.put(mine(luisaBio)).send({ exclusions });
    expect((await put([{ productId: onion, substituteProductIds: [olive] }])).body.error.code).toBe('UNKNOWN_PRODUCT');
    expect((await put([{ productId: onion, substituteProductIds: [onion] }])).body.error.code).toBe('INVALID_SUBSTITUTE');
    expect((await put([{ productId: onion, substituteProductIds: [carrot, carrot] }])).body.error.code).toBe('DUPLICATE_PRODUCT');
    expect((await put([{ productId: onion, substituteProductIds: [carrot] }, { productId: carrot }])).body.error.code).toBe('INVALID_SUBSTITUTE');
  });
});

describe('AC3 defining a composition (US8) and delivering (US6), the producer sees who prefers not to receive a product of it', () => {
  beforeEach(async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion, substituteProductIds: [carrot] }, { productId: pumpkin }] });
    await (await signIn('ana@example.org')).put(mine(anaBio)).send({ exclusions: [{ productId: onion }] });
  });

  it('on each date of the offer, only the subscribers of that date and only the products of that date composition', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(compositionOf(1)).send({ lines: [kg(potato, 2), kg(pumpkin, 1)] }); // 26/01: no onion, pumpkin instead
    const res = await sofia.get(ofOffer());
    expect(res.status).toBe(200);
    const [farmBasket] = res.body.baskets;
    expect(farmBasket.basket).toEqual({ id: basket, name: 'Cabaz da quinta' });
    expect(farmBasket.dates.map(({ deliveryDateId, excluded }: { deliveryDateId: string; excluded: unknown }) => ({ deliveryDateId, excluded }))).toEqual([
      { deliveryDateId: dates[0], excluded: [ // catalogue composition (potato, onion); only Luisa gets it on 12/01
        { product: { id: onion, name: 'Cebola' }, coProducers: [{ id: expect.any(String), name: 'Luisa Marques', substitutes: [{ id: carrot, name: 'Cenoura' }] }] },
      ] },
      { deliveryDateId: dates[1], excluded: [
        { product: { id: pumpkin, name: 'Abóbora' }, coProducers: [{ id: expect.any(String), name: 'Luisa Marques', substitutes: [] }] },
      ] },
    ]);
  });

  it('on a delivery, per co-producer line, the excluded products of that date composition with their substitutes', async () => {
    const rui = await signIn('rui@biogoods.example');
    const first = await rui.get(ofDelivery(0));
    expect(first.status).toBe(200);
    expect(first.body.lines).toEqual([{
      subscriptionId: luisaBio, coProducer: { id: expect.any(String), name: 'Luisa Marques' }, basketId: basket,
      excluded: [{ product: { id: onion, name: 'Cebola' }, substitutes: [{ id: carrot, name: 'Cenoura' }] }],
    }]);
    const second = await rui.get(ofDelivery(1));
    expect(second.body.lines.map((l: { coProducer: { name: string }; excluded: { product: { name: string } }[] }) => [l.coProducer.name, l.excluded.map((e) => e.product.name)]))
      .toEqual([['Ana Costa', ['Cebola']], ['Luisa Marques', ['Cebola']]]);
  });
});

describe('AC3 (continued) with the composition the producer defined for that date', () => {
  it('the delivery view uses that date composition, and the edit window gets every exclusion of the date subscribers', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }, { productId: pumpkin, substituteProductIds: [carrot] }] });
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(compositionOf(1)).send({ lines: [kg(potato, 2), kg(pumpkin, 1)] }); // 26/01: pumpkin, no onion
    const res = await (await signIn('rui@biogoods.example')).get(ofDelivery(1));
    expect(res.body.lines.map((l: { excluded: { product: { name: string }; substitutes: { name: string }[] }[] }) => l.excluded.map((e) => [e.product.name, e.substitutes.map((x) => x.name)])))
      .toEqual([[['Abóbora', ['Cenoura']]]]);
    const window = (await sofia.get(ofOffer())).body.baskets[0].dates[1].subscribersExclusions;
    expect(window.map((e: { product: { name: string } }) => e.product.name)).toEqual(['Abóbora', 'Cebola']);
  });
});

describe('AC4 the producer sees, per product, how many subscribers prefer not to receive it', () => {
  it('counts the subscribers of the basket in its offer, most excluded first', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }, { productId: pumpkin }] });
    await (await signIn('ana@example.org')).put(mine(anaBio)).send({ exclusions: [{ productId: onion }] });
    const res = await (await signIn('sofia@biogoods.example')).get(ofOffer());
    expect(res.body.baskets[0].counts).toEqual([
      { product: { id: onion, name: 'Cebola' }, coProducers: 2 },
      { product: { id: pumpkin, name: 'Abóbora' }, coProducers: 1 },
    ]);
  });

  it('does not count a co-producer who cancelled the subscription (the exclusion stays theirs, Q-US9-1)', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    const ana = await signIn('ana@example.org');
    await ana.put(mine(anaBio)).send({ exclusions: [{ productId: onion }] });
    expect((await ana.delete(`/api/subscriptions/${anaBio}`)).status).toBe(204);
    const res = await (await signIn('sofia@biogoods.example')).get(ofOffer());
    expect(res.body.baskets[0].counts).toEqual([{ product: { id: onion, name: 'Cebola' }, coProducers: 1 }]);
  });
});

describe('AC5 the exclusions are seen only by the co-producer and by the farm that delivers the basket', () => {
  it('another co-producer, the AMAP manager, another farm and farm people without OFFER/DELIVERIES cannot read or change them', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    const ana = await signIn('ana@example.org');
    expect((await ana.get(`/api/subscriptions/${luisaBio}/exclusions`)).status).toBe(404);
    expect((await ana.put(mine(luisaBio)).send({ exclusions: [] })).status).toBe(404);
    expect((await ana.delete(mine(luisaBio))).status).toBe(404);
    for (const who of ['marta@amap.example', 'daniel@serrinha.example', 'tiago@biogoods.example']) {
      const agent = await signIn(who);
      expect((await agent.get(`/api/subscriptions/${luisaBio}/exclusions`)).status).toBe(403);
      expect((await agent.get(ofOffer())).status).toBe(403);
      expect((await agent.get(ofDelivery(0))).status).toBe(403);
    }
    expect((await (await signIn('rui@biogoods.example')).get(ofOffer())).status).toBe(403); // DELIVERIES only: the delivery view
    expect((await (await signIn('sofia@biogoods.example')).get(ofDelivery(0))).status).toBe(200);
  });

  it('another farm reading its own delivery of the same date sees none of BioGoods subscribers exclusions', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    const res = await (await signIn('daniel@serrinha.example')).get(`/api/producers/${serrinha}/subscription-periods/${period}/deliveries/${dates[0]}/exclusions`);
    expect([res.status, res.body.lines]).toEqual([200, []]);
    expect((await (await signIn('rui@biogoods.example')).get(`/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/nope/exclusions`)).status).toBe(404);
  });

  it('the co-producer view of the compositions (US8) does not show other co-producers exclusions', async () => {
    await (await signIn('luisa@example.org')).put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    const res = await (await signIn('ana@example.org')).get(`/api/subscriptions/${anaBio}/basket-compositions`);
    expect(JSON.stringify(res.body)).not.toContain('Luisa');
  });
});

describe('AC6 the co-producer can change or remove a preference', () => {
  it('changes by sending the list again, and removes with an empty list or DELETE (204)', async () => {
    const luisa = await signIn('luisa@example.org');
    await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion, substituteProductIds: [carrot] }, { productId: pumpkin }] });
    const changed = await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion, substituteProductIds: [pumpkin] }] });
    expect(changed.body.exclusions).toEqual([{ product: { id: onion, name: 'Cebola' }, substitutes: [{ id: pumpkin, name: 'Abóbora' }] }]);
    expect((await luisa.put(mine(luisaBio)).send({ exclusions: [] })).body.exclusions).toEqual([]);
    await luisa.put(mine(luisaBio)).send({ exclusions: [{ productId: onion }] });
    expect((await luisa.delete(mine(luisaBio))).status).toBe(204);
    expect((await luisa.get(`/api/subscriptions/${luisaBio}/exclusions`)).body.baskets[0].exclusions).toEqual([]);
  });
});
