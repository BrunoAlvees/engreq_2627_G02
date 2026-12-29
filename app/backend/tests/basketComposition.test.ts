import request from 'supertest';
import { activeSupply } from './activeSupply.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { BasketCompositionService, inUnit } from '../src/domain/basketComposition.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DeliveryService } from '../src/domain/delivery.js';
import type { EmailMessage } from '../src/domain/notification.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionService } from '../src/domain/subscription.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryBasketCompositionRepository } from '../src/repositories/inMemoryBasketCompositionRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US8 – basket composition on each delivery: "Como Produtor quero definir a composição de um cabaz. (...) a sua
// composição pode alterar em cada entrega."
// Each describe is named after its acceptance criterion: _bmad-output/implementation-artifacts/us8-basket-composition.md
// Data: the Sprint Review demo (as in US6). Sofia (BioGoods, farm management) defines the farm basket of each date.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let catalogue: CatalogueService;
let today: CalendarDate;
let sent: EmailMessage[];
let failFor: string | undefined; // an address whose email fails
let period: string; // open, dates 12/01, 26/01, 09/02 2027
let dates: string[];
let bioGoods: string;
let serrinha: string;
let basket: string; // BioGoods farm basket: 2 kg of potatoes in the catalogue
let bioOffer: string;
let serrOffer: string;
let potato: string;
let carrot: string;
let eggProduct: string;
let eggs: string; // BioGoods eggs, one dozen
let potatoBox: string; // BioGoods potatoes in a 500 g box (a simple offer in grams of a product counted in kg)
let olive: string; // a Serrinha product
let luisaBio: string;
let anaBio: string;

async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
const compositions = (offer = bioOffer, producer = bioGoods) => `/api/producers/${producer}/period-offers/${offer}/basket-compositions`;
const one = (date: string, b = basket, offer = bioOffer, producer = bioGoods) => `${compositions(offer, producer)}/${b}/${date}`;
const kg = (productId: string, amount: number) => ({ productId, quantity: { amount, unit: 'KG' } });

beforeEach(async () => {
  today = CalendarDate.parse('2027-01-01', 'today');
  sent = [];
  failFor = undefined;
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
  const compositionService = new BasketCompositionService(
    compositionRepository, offerRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository,
    { send: async (m) => { if (m.to === failFor) throw new Error('smtp down'); sent.push(m); } },
    () => today,
  );
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions, compositions: compositionService,
    deliveries: new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, (p, per, d) => compositionService.keepDelivered(p, per, d)),
  });

  const porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeFarmMember(await person('Sofia Araújo', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  await access.makeFarmMember(await person('Daniel Martins', 'daniel@serrinha.example'), serrinha, [(await access.farmManagementRole(serrinha)).id]);
  // A BioGoods worker who records deliveries but does not prepare the offer (FarmRole without OFFER, D6).
  const deliveriesOnly = await accessRepository.addFarmRole({ id: 'role-del', producerId: bioGoods, name: 'Entregas', permissions: ['DELIVERIES'] });
  await access.makeFarmMember(await person('Rui Entregas', 'rui@biogoods.example'), bioGoods, [deliveriesOnly.id]);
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
  eggProduct = await product(bioGoods, 'Ovos', 'DOZEN');
  olive = await product(serrinha, 'Azeite', 'L');
  eggs = (await catalogue.createSimpleOffer(bioGoods, { productId: eggProduct, packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350 } })).id;
  potatoBox = (await catalogue.createSimpleOffer(bioGoods, { productId: potato, packaging: { amount: 500, unit: 'G' }, referencePrice: { cents: 150 } })).id;
  basket = (await catalogue.createBasket(bioGoods, {
    name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 }, composition: [kg(potato, 2)],
  })).id;
  const oil = (await catalogue.createSimpleOffer(serrinha, { productId: olive, packaging: { amount: 0.75, unit: 'L' }, referencePrice: { cents: 1200 } })).id;

  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26', '2027-02-09']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period);
  const bio = await offers.create(bioGoods, {
    periodId: period,
    lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: [dates[0], dates[1]] }, { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] },
      { offerKind: 'simple', offerId: potatoBox, deliveryDateIds: [dates[1]] }],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  });
  bioOffer = bio.id;
  const serr = await offers.create(serrinha, { periodId: period, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[0]] }], paymentOptions: [{ schedule: 'UPFRONT' }] });
  serrOffer = serr.id;

  // Luisa: 2 baskets on 12/01 and 1 on 26/01, and eggs; Ana: 1 basket on 12/01; Rita only Serrinha's oil.
  const b = (d: number, quantity = 1) => ({ offerKind: 'composite', offerId: basket, deliveryDateId: dates[d], quantity });
  const pay = bio.paymentOptions[0].id;
  luisaBio = (await subscriptions.subscribe(luisa, period, {
    periodOfferId: bioOffer, paymentOptionId: pay, lines: [b(0, 2), b(1), { offerKind: 'simple', offerId: eggs, deliveryDateId: dates[0], quantity: 3 },
      { offerKind: 'simple', offerId: potatoBox, deliveryDateId: dates[1], quantity: 2 }],
  })).id;
  anaBio = (await subscriptions.subscribe(ana, period, { periodOfferId: bioOffer, paymentOptionId: pay, lines: [b(0)] })).id;
  await subscriptions.subscribe(rita, period, {
    periodOfferId: serrOffer, paymentOptionId: serr.paymentOptions[0].id, lines: [{ offerKind: 'simple', offerId: oil, deliveryDateId: dates[0], quantity: 1 }],
  });
});

describe('AC1 the producer defines the composition of a basket of its period offer on a delivery date', () => {
  it('saves products of its catalogue with quantities for one date (200), without touching the other dates', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1.5), kg(carrot, 1)] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ basket: { id: basket, name: 'Cabaz da quinta' }, deliveryDate: { id: dates[0], date: '2027-01-12' }, own: true, publishedAt: null, delivered: false });
    expect(res.body.lines).toEqual([
      { productId: potato, productName: 'Batata', quantity: { amount: 1.5, unit: 'KG' } },
      { productId: carrot, productName: 'Cenoura', quantity: { amount: 1, unit: 'KG' } },
    ]);
    const list = await sofia.get(compositions());
    expect(list.status).toBe(200);
    expect(list.body.compositions.map((c: { deliveryDate: { date: string }; own: boolean; lines: unknown[] }) => [c.deliveryDate.date, c.own, c.lines.length]))
      .toEqual([['2027-01-12', true, 2], ['2027-01-26', false, 1]]);
  });

  it('changes it by sending it again (PUT replaces the lines)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1.5), kg(carrot, 1)] });
    const res = await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 3)] });
    expect(res.body.lines).toEqual([{ productId: carrot, productName: 'Cenoura', quantity: { amount: 3, unit: 'KG' } }]);
  });

  it('refuses an empty list, a repeated product, a wrong unit or quantity (422)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.put(one(dates[0])).send({ lines: [] })).body.error.code).toBe('EMPTY_COMPOSITION');
    expect((await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1), kg(potato, 2)] })).body.error.code).toBe('DUPLICATE_LINE');
    expect((await sofia.put(one(dates[0])).send({ lines: [{ productId: potato, quantity: { amount: 1, unit: 'UNIT' } }] })).body.error.code).toBe('UNIT_MISMATCH');
    const zero = await sofia.put(one(dates[0])).send({ lines: [kg(potato, 0)] });
    expect([zero.status, zero.body.error.code]).toEqual([422, 'INVALID_QUANTITY']);
  });

  it('answers 404 for a basket not offered on that date, an unknown offer or another farm offer', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.put(one(dates[2])).send({ lines: [kg(potato, 1)] })).status).toBe(404); // basket not on 09/02
    expect((await sofia.put(one(dates[0], eggs)).send({ lines: [kg(potato, 1)] })).status).toBe(404); // not a basket
    expect((await sofia.get(compositions('nope'))).status).toBe(404);
    expect((await sofia.get(compositions(serrOffer))).status).toBe(404); // Serrinha's offer under BioGoods
  });
});

describe('AC2 a date without its own composition uses the basket composition from the catalogue', () => {
  it('shows the catalogue lines as not own, and follows the catalogue when it changes', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const before = (await sofia.get(compositions())).body.compositions[1];
    expect(before).toMatchObject({ own: false, lines: [{ productId: potato, productName: 'Batata', quantity: { amount: 2, unit: 'KG' } }] });
    await catalogue.updateBasket(bioGoods, basket, {
      name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 }, composition: [kg(carrot, 4)],
    });
    const after = (await sofia.get(compositions())).body.compositions[1];
    expect(after.lines).toEqual([{ productId: carrot, productName: 'Cenoura', quantity: { amount: 4, unit: 'KG' } }]);
  });
});

describe('AC3 publishing the composition of a date tells each co-producer subscribed to that basket on that date', () => {
  it('emails Ana and Luisa (subscribed on 12/01) with the list of products, not Rita (only Serrinha)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1.5), kg(carrot, 1)] });
    const res = await sofia.post(`${one(dates[0])}/publication`);
    expect(res.status).toBe(200);
    expect(res.body.composition.publishedAt).not.toBeNull();
    expect(res.body.notifications.map((n: { coProducerName: string; status: string }) => [n.coProducerName, n.status]))
      .toEqual([['Ana Costa', 'SENT'], ['Luisa Marques', 'SENT']]);
    expect(sent.map((m) => m.to).sort()).toEqual(['ana@example.org', 'luisa@example.org']);
    expect(sent[0].subject).toBe('BioGoods: composição do cabaz "Cabaz da quinta" para 12/01/2027');
    expect(sent[0].text).toContain('- Batata: 1,5 kg');
    expect(sent[0].text).toContain('- Cenoura: 1 kg');
  });

  it('on 26/01 tells only Luisa; publishing a date with no own composition announces (and keeps) the catalogue one', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.post(`${one(dates[1])}/publication`);
    expect(res.body.notifications.map((n: { coProducerName: string }) => n.coProducerName)).toEqual(['Luisa Marques']);
    expect(res.body.composition).toMatchObject({ own: true, lines: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }] });
    await catalogue.updateBasket(bioGoods, basket, {
      name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 }, composition: [kg(carrot, 4)],
    });
    expect((await sofia.get(compositions())).body.compositions[1].lines[0].productId).toBe(potato);
  });

  it('a change after publishing is marked as such; publishing again tells them again (Q-US8-3)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.post(`${one(dates[1])}/publication`)).body.composition.changedSincePublication).toBe(false);
    const changed = await sofia.put(one(dates[1])).send({ lines: [kg(carrot, 2)] });
    expect(changed.body).toMatchObject({ changedSincePublication: true });
    expect(changed.body.publishedAt).not.toBeNull();
    const again = await sofia.post(`${one(dates[1])}/publication`);
    expect(again.body.composition.changedSincePublication).toBe(false);
    expect(sent).toHaveLength(2);
    expect(sent[1].text).toContain('- Cenoura: 2 kg');
  });

  it('reports an email that could not be sent, without undoing the publication', async () => {
    failFor = 'ana@example.org';
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.post(`${one(dates[0])}/publication`);
    expect(res.status).toBe(200);
    expect(res.body.notifications.map((n: { coProducerName: string; status: string; reason?: string }) => [n.coProducerName, n.status, n.reason]))
      .toEqual([['Ana Costa', 'FAILED', 'SEND_ERROR'], ['Luisa Marques', 'SENT', undefined]]);
    expect(res.body.composition.publishedAt).not.toBeNull();
  });
});

describe('AC4 the co-producer sees the composition of each basket delivery in their subscriptions', () => {
  it('Luisa sees what was published for 12/01 (own composition) and 26/01 (catalogue); eggs are not a basket', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1.5), kg(carrot, 1)] });
    await sofia.post(`${one(dates[0])}/publication`);
    await sofia.post(`${one(dates[1])}/publication`);
    const luisa = await signIn('luisa@example.org');
    const res = await luisa.get(`/api/subscriptions/${luisaBio}/basket-compositions`);
    expect(res.status).toBe(200);
    expect(res.body.compositions.map((c: { deliveryDate: { date: string }; lines: { productName: string }[] }) =>
      [c.deliveryDate.date, c.lines.map((l) => l.productName)])).toEqual([
      ['2027-01-12', ['Batata', 'Cenoura']],
      ['2027-01-26', ['Batata']],
    ]);
  });

  it("answers 404 for someone else's subscription", async () => {
    const ana = await signIn('ana@example.org');
    expect((await ana.get(`/api/subscriptions/${luisaBio}/basket-compositions`)).status).toBe(404);
    expect((await ana.get(`/api/subscriptions/${anaBio}/basket-compositions`)).status).toBe(200);
  });
});

describe('AC5 the producer sees, per product, the quantities delivered in past delivery dates', () => {
  it('breaks the delivered baskets into products with the composition of that date, and adds the simple offers', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(potato, 1.5), kg(carrot, 1)] });
    // US6: on 12/01 Luisa got 2 baskets and 2 dozen eggs (1 missing), Ana 1 basket.
    const recorded = await sofia.put(`/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/${dates[0]}`).send({
      lines: [
        { subscriptionId: luisaBio, offerKind: 'composite', offerId: basket, deliveredQuantity: 2 },
        { subscriptionId: luisaBio, offerKind: 'simple', offerId: eggs, deliveredQuantity: 2 },
        { subscriptionId: anaBio, offerKind: 'composite', offerId: basket, deliveredQuantity: 1 },
      ],
    });
    expect(recorded.status).toBe(200);
    const res = await sofia.get(`/api/producers/${bioGoods}/subscription-periods/${period}/delivered-products`);
    expect(res.status).toBe(200);
    expect(res.body.products.map((p: { deliveryDate: { date: string }; productName: string; quantity: unknown }) => [p.deliveryDate.date, p.productName, p.quantity]))
      .toEqual([
        ['2027-01-12', 'Batata', { amount: 4.5, unit: 'KG' }],
        ['2027-01-12', 'Cenoura', { amount: 3, unit: 'KG' }],
        ['2027-01-12', 'Ovos', { amount: 2, unit: 'DOZEN' }],
      ]); // 26/01 not delivered yet: not counted
  });

  it('uses the catalogue composition for a date without its own, adds the 500 g boxes to the kilos, and keeps it once delivered', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    // US6: on 26/01 Luisa got her basket (catalogue: 2 kg of potatoes) and 2 boxes of 500 g of potatoes.
    const recorded = await sofia.put(`/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/${dates[1]}`).send({
      lines: [
        { subscriptionId: luisaBio, offerKind: 'composite', offerId: basket, deliveredQuantity: 1 },
        { subscriptionId: luisaBio, offerKind: 'simple', offerId: potatoBox, deliveredQuantity: 2 },
      ],
    });
    expect(recorded.status).toBe(200);
    const url = `/api/producers/${bioGoods}/subscription-periods/${period}/delivered-products`;
    const expected = [{ deliveryDate: { id: dates[1], date: '2027-01-26' }, productId: potato, productName: 'Batata', quantity: { amount: 3, unit: 'KG' } }];
    expect((await sofia.get(url)).body.products).toEqual(expected);
    // the catalogue basket changes later: what was delivered on 26/01 does not
    await catalogue.updateBasket(bioGoods, basket, {
      name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 }, composition: [kg(carrot, 4)],
    });
    expect((await sofia.get(url)).body.products).toEqual(expected);
    expect((await sofia.get(compositions())).body.compositions[1]).toMatchObject({ delivered: true, lines: [{ productId: potato }] });
  });

  it('adds grams to kilos and millilitres to litres', () => {
    expect(inUnit({ amount: 500, unit: 'G' }, 'KG')).toEqual({ amount: 0.5, unit: 'KG' });
    expect(inUnit({ amount: 1.5, unit: 'L' }, 'ML')).toEqual({ amount: 1500, unit: 'ML' });
    expect(inUnit({ amount: 1, unit: 'DOZEN' }, 'UNIT')).toBeUndefined();
  });
});

describe('AC6 only farm people with the offer permission define a composition, and only with the farm products', () => {
  it('refuses another farm, a farm member without OFFER and a co-producer (403), and no session (401)', async () => {
    const body = { lines: [kg(potato, 1)] };
    expect((await (await signIn('daniel@serrinha.example')).put(one(dates[0])).send(body)).status).toBe(403);
    expect((await (await signIn('rui@biogoods.example')).put(one(dates[0])).send(body)).status).toBe(403);
    expect((await (await signIn('rui@biogoods.example')).post(`${one(dates[0])}/publication`)).status).toBe(403);
    expect((await (await signIn('luisa@example.org')).put(one(dates[0])).send(body)).status).toBe(403);
    expect((await (await signIn('rui@biogoods.example')).get(`/api/producers/${bioGoods}/subscription-periods/${period}/delivered-products`)).status).toBe(403);
    // reading the farm's compositions (drafts included) is for the same people
    for (const who of ['daniel@serrinha.example', 'rui@biogoods.example', 'luisa@example.org']) {
      expect((await (await signIn(who)).get(compositions())).status).toBe(403);
    }
    expect((await request(app).put(one(dates[0])).send(body)).status).toBe(401);
  });

  it("refuses another farm's product (422 UNKNOWN_PRODUCT) and keeps a product in use from being deleted (409)", async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.put(one(dates[0])).send({ lines: [{ productId: olive, quantity: { amount: 1, unit: 'L' } }] });
    expect([res.status, res.body.error.code]).toEqual([422, 'UNKNOWN_PRODUCT']);
    await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] });
    const del = await sofia.delete(`/api/producers/${bioGoods}/products/${carrot}`);
    expect([del.status, del.body.error.code]).toEqual([409, 'PRODUCT_IN_USE']);
  });
});

describe('AC7 a composition of a date already delivered cannot be changed', () => {
  it('refuses changing or publishing once the delivery is recorded (409 ALREADY_DELIVERED)', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(`/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/${dates[0]}`).send({
      lines: [
        { subscriptionId: luisaBio, offerKind: 'composite', offerId: basket, deliveredQuantity: 2 },
        { subscriptionId: luisaBio, offerKind: 'simple', offerId: eggs, deliveredQuantity: 3 },
        { subscriptionId: anaBio, offerKind: 'composite', offerId: basket, deliveredQuantity: 1 },
      ],
    });
    const res = await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] });
    expect([res.status, res.body.error.code]).toEqual([409, 'ALREADY_DELIVERED']);
    expect((await sofia.post(`${one(dates[0])}/publication`)).status).toBe(409);
    expect((await sofia.get(compositions())).body.compositions[0].delivered).toBe(true);
  });

  it('refuses a date that has passed, even if not recorded', async () => {
    today = CalendarDate.parse('2027-01-13', 'today');
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] })).status).toBe(409);
    expect((await sofia.put(one(dates[1])).send({ lines: [kg(carrot, 1)] })).status).toBe(200);
  });
});

type Seen = { deliveryDate: { date: string }; publishedAt: string | null; lines: { productName: string; quantity: { amount: number } }[] };
const seenByLuisa = async () => {
  const res = await (await signIn('luisa@example.org')).get(`/api/subscriptions/${luisaBio}/basket-compositions`);
  return (res.body.compositions as Seen[]).map((c) => c.lines.map((l) => `${l.productName} ${l.quantity.amount}`));
};

describe('AC8 the co-producer only sees what was published', () => {
  it('sees nothing before publication, and the published list until the change is published', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] });
    expect(await seenByLuisa()).toEqual([[], []]);
    await sofia.post(`${one(dates[0])}/publication`);
    await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 3)] });
    expect(await seenByLuisa()).toEqual([['Cenoura 1'], []]);
    await sofia.post(`${one(dates[0])}/publication`);
    expect(await seenByLuisa()).toEqual([['Cenoura 3'], []]);
  });

  it('once the date has passed, sees the composition that applied on it', async () => {
    today = CalendarDate.parse('2027-01-13', 'today');
    expect(await seenByLuisa()).toEqual([['Batata 2'], []]);
  });
});

describe('AC9 the producer goes back to the catalogue composition of a date', () => {
  it('removes the own composition (200) and frees its products', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] });
    const res = await sofia.delete(one(dates[0]));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ own: false, changedSincePublication: false, lines: [{ productId: potato }] });
    expect((await sofia.delete(`/api/producers/${bioGoods}/products/${carrot}`)).status).toBe(204);
  });

  it('after publication, the co-producers keep the published list until it is published again', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.put(one(dates[0])).send({ lines: [kg(carrot, 1)] });
    await sofia.post(`${one(dates[0])}/publication`);
    expect((await sofia.delete(one(dates[0]))).body).toMatchObject({ own: false, changedSincePublication: true });
    expect(await seenByLuisa()).toEqual([['Cenoura 1'], []]);
  });

  it('refuses a delivered date (409) and people without the offer permission (403)', async () => {
    expect((await (await signIn('rui@biogoods.example')).delete(one(dates[0]))).status).toBe(403);
    today = CalendarDate.parse('2027-01-13', 'today');
    expect((await (await signIn('sofia@biogoods.example')).delete(one(dates[0]))).body.error.code).toBe('ALREADY_DELIVERED');
  });
});

describe('AC10 the producer sees, per product, what is subscribed on the dates still to deliver', () => {
  const url = () => `/api/producers/${bioGoods}/subscription-periods/${period}/subscribed-products`;
  const rows = (body: { products: { deliveryDate: { date: string }; productName: string; quantity: { amount: number; unit: string } }[] }) =>
    body.products.map((p) => `${p.deliveryDate.date} ${p.productName} ${p.quantity.amount} ${p.quantity.unit}`);

  it('breaks the subscribed baskets into products and leaves out the delivered dates', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const res = await sofia.get(url());
    expect(res.status).toBe(200);
    // 12/01: 3 baskets (2 kg of potatoes each) and 3 dozen eggs; 26/01: 1 basket and 2 boxes of 500 g
    expect(rows(res.body)).toEqual(['2027-01-12 Batata 6 KG', '2027-01-12 Ovos 3 DOZEN', '2027-01-26 Batata 3 KG']);
    today = CalendarDate.parse('2027-01-13', 'today');
    expect(rows((await sofia.get(url())).body)).toEqual(['2027-01-26 Batata 3 KG']);
  });

  it('is only for the farm people with the offer permission (403)', async () => {
    expect((await (await signIn('rui@biogoods.example')).get(url())).status).toBe(403);
  });
});

describe('AC11 the email says how many baskets the co-producer has on that date', () => {
  it('tells Luisa 2 baskets and Ana 1', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.post(`${one(dates[0])}/publication`);
    const textTo = (to: string) => sent.find((m) => m.to === to)!.text;
    expect(textTo('luisa@example.org')).toContain('tem 2 cabazes "Cabaz da quinta" de BioGoods.\nCada um leva:');
    expect(textTo('ana@example.org')).toContain('tem 1 cabaz "Cabaz da quinta" de BioGoods.\nO cabaz leva:');
  });
});
