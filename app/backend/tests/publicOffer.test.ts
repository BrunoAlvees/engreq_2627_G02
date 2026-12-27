import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { $Enums } from '@prisma/client';
import { activeSupply } from './activeSupply.js';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { JoiningService } from '../src/domain/joiningRequest.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { PublicOfferService } from '../src/domain/publicOffer.js';
import { REGIONS } from '../src/domain/region.js';
import { SubscriptionService } from '../src/domain/subscription.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryJoiningRequestRepository } from '../src/repositories/inMemoryJoiningRequestRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// US10: "Como visitante quero poder ver a oferta dos produtores nas AMAP activas na minha região."
// Each describe is named after its acceptance criterion: _bmad-output/implementation-artifacts/us10-visitor-offers.md
// Real access rules (no openAccess): what a visitor may do without signing in is part of the story.
// "Today" is fixed so that periods can end in the tests.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let periods: SubscriptionPeriodService;
let today: CalendarDate;
let porto: string; // PORTO, open period with two farms' offers
let gaia: string; // PORTO, open period, one supplying farm without an offer yet
let braga: string; // BRAGA, open period
let lisboa: string; // LISBOA, draft period only (not active)
let coimbra: string; // COIMBRA, no period at all (not active)
let dates: string[];

const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const names = (body: { name: string }[]) => body.map((a) => a.name);

beforeEach(async () => {
  today = CalendarDate.parse('2027-01-02', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const accessRepository = new InMemoryAccessRepository();
  const catalogue = new CatalogueService(catalogueRepository, offerRepository);
  periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const offers = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository);
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  const subscriptions = new SubscriptionService(
    subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today,
  );
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions,
    joining: new JoiningService(new InMemoryJoiningRequestRepository(), access, periodRepository),
    publicOffers: new PublicOfferService(periodRepository, supplies, subscriptions, () => today),
  });

  porto = (await periods.createAmap({ name: 'AMAP Porto', region: 'PORTO' })).id;
  gaia = (await periods.createAmap({ name: 'AMAP Gaia', region: 'PORTO' })).id;
  braga = (await periods.createAmap({ name: 'AMAP Braga', region: 'BRAGA' })).id;
  lisboa = (await periods.createAmap({ name: 'AMAP Lisboa', region: 'LISBOA' })).id;
  coimbra = (await periods.createAmap({ name: 'AMAP Coimbra', region: 'COIMBRA' })).id;

  // AMAP Porto: two farms with offers, a manager and a co-producer (personal data that must never be public).
  const bioGoods = (await catalogue.createProducer({ name: 'BioGoods', email: 'farm@biogoods.example', photoUrl: PHOTO })).id;
  const serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  const trigo = (await catalogue.createProducer({ name: 'Trigo do Umbigo' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await supplies.changeByAmap(porto, trigo, { status: 'INVITED' }); // invited, not accepted: not a supplier yet
  await activeSupply(supplies, gaia, trigo);
  await activeSupply(supplies, braga, bioGoods);
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeCoProducer(await person('Luisa Marques', 'luisa@example.org'), porto);

  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const potato = (await catalogue.createProduct(bioGoods, { name: 'Potato', description: 'Waxy', photoUrl: PHOTO, typeId: type, unit: 'KG' })).id;
  const egg = (await catalogue.createProduct(bioGoods, { name: 'Eggs', description: 'Free range', photoUrl: PHOTO, typeId: type, unit: 'DOZEN' })).id;
  const eggs = (await catalogue.createSimpleOffer(bioGoods, { productId: egg, packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350 } })).id;
  const basket = (
    await catalogue.createBasket(bioGoods, {
      name: 'Farm basket', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 },
      composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
    })
  ).id;
  const olive = (await catalogue.createProduct(serrinha, { name: 'Olive oil', description: 'Extra virgin', photoUrl: PHOTO, typeId: type, unit: 'L' })).id;
  const oil = (await catalogue.createSimpleOffer(serrinha, { productId: olive, packaging: { amount: 0.75, unit: 'L' }, referencePrice: { cents: 1200 } })).id;

  const portoPeriod = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26']) dates.push((await periods.addDeliveryDate(portoPeriod, { date })).id);
  await periods.openPeriod(portoPeriod, { subscriptionDeadline: '2027-01-08' });
  await offers.create(bioGoods, {
    periodId: portoPeriod,
    lines: [
      { offerKind: 'composite', offerId: basket, deliveryDateIds: dates },
      { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] },
    ],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  });
  await offers.create(serrinha, {
    periodId: portoPeriod,
    lines: [{ offerKind: 'simple', offerId: oil, deliveryDateIds: [dates[1]] }],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  });

  for (const amap of [gaia, braga]) {
    const id = (await periods.createPeriod(amap, { start: '2027-01-01', end: '2027-03-31' })).id;
    await periods.addDeliveryDate(id, { date: '2027-01-15' });
    await periods.openPeriod(id);
  }
  await periods.createPeriod(lisboa, { start: '2027-01-01', end: '2027-03-31' }); // stays a draft
});

describe('US10 AC1: without signing in, a visitor sees the active AMAPs', () => {
  it('lists the active AMAPs by name, with region, open period and producers, without a session', async () => {
    const res = await request(app).get('/api/public/amaps');
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual(['AMAP Braga', 'AMAP Gaia', 'AMAP Porto']);
    const portoCard = res.body.find((a: { id: string }) => a.id === porto);
    expect(portoCard).toEqual({
      id: porto,
      name: 'AMAP Porto',
      region: 'PORTO',
      period: { start: '2027-01-01', end: '2027-06-30', subscriptionDeadline: '2027-01-08', subscriptionsOpen: true, deliveryDates: ['2027-01-12', '2027-01-26'] },
      producers: [{ id: expect.any(String), name: 'BioGoods' }, { id: expect.any(String), name: 'Quinta da Serrinha' }],
    });
  });

  it('lists an AMAP whose region is not set yet (created before US10) only when no region is chosen', async () => {
    const old = (await periods.createAmap({ name: 'AMAP Antiga' })).id;
    const id = (await periods.createPeriod(old, { start: '2027-01-01', end: '2027-03-31' })).id;
    await periods.addDeliveryDate(id, { date: '2027-01-15' });
    await periods.openPeriod(id);
    const all = await request(app).get('/api/public/amaps');
    expect(all.body.find((a: { id: string }) => a.id === old).region).toBeNull();
    expect(names((await request(app).get('/api/public/amaps?region=PORTO')).body)).not.toContain('AMAP Antiga');
  });
});

describe('US10 AC2: the visitor chooses a region and sees only its active AMAPs', () => {
  it('filters by region', async () => {
    expect(names((await request(app).get('/api/public/amaps?region=PORTO')).body)).toEqual(['AMAP Gaia', 'AMAP Porto']);
    expect(names((await request(app).get('/api/public/amaps?region=BRAGA')).body)).toEqual(['AMAP Braga']);
    expect((await request(app).get('/api/public/amaps?region=FARO')).body).toEqual([]);
  });

  it('the regions of the domain are the ones of the database (Prisma enum Region)', () => {
    expect([...REGIONS].sort()).toEqual(Object.values($Enums.Region).sort());
  });

  it('refuses a region that is not on the list (422)', async () => {
    for (const q of ['region=porto', 'region=Gondomar', 'region=PORTO&region=BRAGA']) {
      const res = await request(app).get(`/api/public/amaps?${q}`);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_REGION');
    }
  });

  it('the FAIR administrator sets the region when creating or editing an AMAP; nobody else can', async () => {
    await access.makeFairAdministrator(await person('FAIR', 'fair@example.org'));
    const fair = await signIn('fair@example.org');
    const created = await fair.post('/api/amaps').send({ name: 'AMAP Faro', region: 'FARO' });
    expect(created.status).toBe(201);
    expect(created.body.region).toBe('FARO');
    expect((await fair.post('/api/amaps').send({ name: 'AMAP X', region: 'ALGARVE' })).body.error.code).toBe('INVALID_REGION');

    const changed = await fair.put(`/api/amaps/${coimbra}/region`).send({ region: 'AVEIRO' });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ id: coimbra, name: 'AMAP Coimbra', region: 'AVEIRO' });
    expect((await fair.put(`/api/amaps/${coimbra}/region`).send({ region: null })).body.region).toBeNull();
    expect((await fair.put(`/api/amaps/${coimbra}/region`).send({})).status).toBe(422);
    expect((await fair.put('/api/amaps/nope/region').send({ region: 'PORTO' })).status).toBe(404);

    const manager = await signIn('gestao@porto.example');
    expect((await manager.put(`/api/amaps/${porto}/region`).send({ region: 'BRAGA' })).status).toBe(403);
    expect((await request(app).put(`/api/amaps/${porto}/region`).send({ region: 'BRAGA' })).status).toBe(401);
  });
});

describe('US10 AC3: for an AMAP, the producers and their offer in the open period', () => {
  it('shows each supplying farm with its products and baskets, photo, reference price and delivery dates', async () => {
    const res = await request(app).get(`/api/public/amaps/${porto}`);
    expect(res.status).toBe(200);
    expect(res.body.period.deliveryDates).toEqual(['2027-01-12', '2027-01-26']);
    expect(res.body.producers.map((p: { name: string }) => p.name)).toEqual(['BioGoods', 'Quinta da Serrinha']);
    const [bio, serrinha] = res.body.producers;
    expect(bio.photoUrl).toBe(PHOTO);
    expect(bio.items).toEqual([
      {
        offerKind: 'composite', offerId: expect.any(String), name: 'Farm basket', description: 'Seasonal', photoUrl: PHOTO,
        packaging: null, referencePrice: { cents: 1650, currency: 'EUR' }, deliveryDates: ['2027-01-12', '2027-01-26'],
      },
      {
        offerKind: 'simple', offerId: expect.any(String), name: 'Eggs', description: 'Free range', photoUrl: PHOTO,
        packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350, currency: 'EUR' }, deliveryDates: ['2027-01-12'],
      },
    ]);
    expect(serrinha.items.map((i: { name: string; deliveryDates: string[] }) => [i.name, i.deliveryDates])).toEqual([['Olive oil', ['2027-01-26']]]);
  });

  it('a farm that supplies the AMAP but has no offer yet is shown without items; an invited farm is not shown', async () => {
    const res = await request(app).get(`/api/public/amaps/${gaia}`);
    expect(res.body.producers).toEqual([{ id: expect.any(String), name: 'Trigo do Umbigo', photoUrl: null, items: [] }]);
    const portoProducers = (await request(app).get(`/api/public/amaps/${porto}`)).body.producers.map((p: { name: string }) => p.name);
    expect(portoProducers).not.toContain('Trigo do Umbigo');
  });

  it('a visitor can load an uploaded photo (GET only); uploading one still needs sign-in', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b30000000049454e44ae426082', 'hex');
    await access.makeFairAdministrator(await person('FAIR', 'fair@example.org'));
    const uploaded = await (await signIn('fair@example.org')).post('/api/photos').set('Content-Type', 'image/png').send(png);
    expect(uploaded.status).toBe(201);
    const res = await request(app).get(uploaded.body.url);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect((await request(app).post('/api/photos').set('Content-Type', 'image/png').send(png)).status).toBe(401);
  });

  it('after the subscription deadline the AMAP is still listed, but its period says subscriptions are closed', async () => {
    today = CalendarDate.parse('2027-01-09', 'today'); // Porto's deadline was 08/01
    const res = await request(app).get(`/api/public/amaps/${porto}`);
    expect(res.status).toBe(200);
    expect(res.body.period).toMatchObject({ subscriptionDeadline: '2027-01-08', subscriptionsOpen: false });
    expect((await request(app).get(`/api/public/amaps/${gaia}`)).body.period.subscriptionsOpen).toBe(true); // no deadline
  });

  it('an unknown AMAP is 404', async () => {
    expect((await request(app).get('/api/public/amaps/nope')).status).toBe(404);
  });
});

describe('US10 AC4: no personal data, subscriptions, payments or accounts on the public page', () => {
  it('the public answers carry no person, contact, subscription, payment or account data', async () => {
    // A subscription exists, so the test would see it if it leaked.
    const luisa = await signIn('luisa@example.org');
    const portoPeriod = (await periods.listPeriods(porto))[0].id;
    const [bio] = (await luisa.get(`/api/subscription-periods/${portoPeriod}/period-offers`)).body.offers;
    const sub = await luisa.post(`/api/subscription-periods/${portoPeriod}/subscriptions`).send({
      periodOfferId: bio.periodOfferId,
      paymentOptionId: bio.paymentOptions[0].id,
      lines: [{ offerKind: 'composite', offerId: bio.items[0].offerId, deliveryDateId: dates[0], quantity: 1 }],
    });
    expect(sub.status).toBe(201);

    for (const path of ['/api/public/amaps', `/api/public/amaps/${porto}`]) {
      const text = JSON.stringify((await request(app).get(path)).body);
      for (const secret of ['Luisa', 'luisa@example.org', 'Gestora', 'gestao@porto.example', 'farm@biogoods.example', sub.body.id, bio.periodOfferId]) {
        expect(text).not.toContain(secret);
      }
      expect(text).not.toMatch(/email|phone|payment|coProducer|manager|account|instalment|periodOfferId/i);
    }
    // only these fields leave the server (any new one must be added here on purpose)
    const list = (await request(app).get('/api/public/amaps')).body;
    const page = (await request(app).get(`/api/public/amaps/${porto}`)).body;
    const periodKeys = ['deliveryDates', 'end', 'start', 'subscriptionDeadline', 'subscriptionsOpen'];
    for (const a of list) {
      expect(Object.keys(a).sort()).toEqual(['id', 'name', 'period', 'producers', 'region']);
      expect(Object.keys(a.period).sort()).toEqual(periodKeys);
      for (const p of a.producers) expect(Object.keys(p).sort()).toEqual(['id', 'name']);
    }
    expect(Object.keys(page).sort()).toEqual(['id', 'name', 'period', 'producers', 'region']);
    expect(Object.keys(page.period).sort()).toEqual(periodKeys);
    for (const p of page.producers) {
      expect(Object.keys(p).sort()).toEqual(['id', 'items', 'name', 'photoUrl']);
      for (const i of p.items) {
        expect(Object.keys(i).sort()).toEqual(['deliveryDates', 'description', 'name', 'offerId', 'offerKind', 'packaging', 'photoUrl', 'referencePrice']);
      }
    }
  });
});

describe('US10 AC5: the public routes only read; every change still needs sign-in', () => {
  it('without a session, only reading the public routes works; any change is refused', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      expect((await request(app)[method]('/api/public/amaps').send({ name: 'X' })).status).toBe(401);
      expect((await request(app)[method](`/api/public/amaps/${porto}`).send({})).status).toBe(401);
    }
    // the rest of the API still needs a session
    expect((await request(app).get('/api/amaps')).status).toBe(401);
    expect((await request(app).get(`/api/amaps/${porto}/producers`)).status).toBe(401);
    expect((await request(app).post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).status).toBe(401);
  });

  it('even signed in, the public routes accept no change', async () => {
    const manager = await signIn('gestao@porto.example');
    expect((await manager.post('/api/public/amaps').send({ name: 'X' })).status).toBe(403);
    expect((await manager.delete(`/api/public/amaps/${porto}`)).status).toBe(403);
  });
});

describe('US10 AC6: an AMAP without an open period, or with a draft period only, is not listed', () => {
  it('leaves out AMAPs with only a draft period or no period, and their page is 404', async () => {
    const listed = names((await request(app).get('/api/public/amaps')).body);
    expect(listed).not.toContain('AMAP Lisboa');
    expect(listed).not.toContain('AMAP Coimbra');
    expect((await request(app).get('/api/public/amaps?region=LISBOA')).body).toEqual([]);
    for (const amap of [lisboa, coimbra]) expect((await request(app).get(`/api/public/amaps/${amap}`)).status).toBe(404);
  });

  it('with two open periods, shows the current one, then the next once the current has ended', async () => {
    const next = (await periods.createPeriod(gaia, { start: '2027-04-01', end: '2027-06-30' })).id;
    await periods.addDeliveryDate(next, { date: '2027-04-10' });
    await periods.openPeriod(next);
    const gaiaNow = async () => (await request(app).get('/api/public/amaps?region=PORTO')).body.find((a: { id: string }) => a.id === gaia);
    expect((await gaiaNow()).period.start).toBe('2027-01-01');
    today = CalendarDate.parse('2027-04-01', 'today');
    expect((await gaiaNow()).period).toMatchObject({ start: '2027-04-01', deliveryDates: ['2027-04-10'] });
    expect((await request(app).get(`/api/public/amaps/${gaia}`)).body.period.start).toBe('2027-04-01');
  });

  it('an open period that has ended no longer makes the AMAP active', async () => {
    today = CalendarDate.parse('2027-04-01', 'today'); // Gaia's and Braga's periods ended on 31/03
    expect(names((await request(app).get('/api/public/amaps')).body)).toEqual(['AMAP Porto']);
    expect((await request(app).get(`/api/public/amaps/${braga}`)).status).toBe(404);
  });
});

describe('US10 AC7: "Quero aderir" starts the joining request (T7)', () => {
  it('a visitor finds an AMAP on the public page, creates an account and asks to join it', async () => {
    const [found] = (await request(app).get('/api/public/amaps?region=BRAGA')).body;
    const visitor = request.agent(app);
    expect((await visitor.post('/api/people').send({ name: 'Rita Sousa', email: 'rita@example.org', password: PASSWORD })).status).toBe(201);
    const asked = await visitor.post(`/api/amaps/${found.id}/joining-requests`).send({ acceptTerms: true });
    expect(asked.status).toBe(201);
    expect(asked.body).toMatchObject({ amap: { id: braga, name: 'AMAP Braga' }, status: 'PENDING' });
  });
});
