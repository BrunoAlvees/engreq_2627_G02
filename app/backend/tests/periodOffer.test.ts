import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';
import { openAccess } from './openAccess.js';

// US3: "As a Producer I want to create the offer of products in the subscription period defined by the AMAP
// management: choose the delivery dates, choose from my catalogue which products I deliver and on which dates,
// and define the forms of payment and their splitting (full or in instalments)."
// Each `describe` is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us3-producer-offer.md
// Authorisation (only the farm's own people) waits for authentication (T6).

const PHOTO = 'https://example.org/photo.jpg';

let app: ReturnType<typeof createApp>;
let producerId: string;
let otherProducerId: string;
let periodId: string; // open, with 3 delivery dates
let dateIds: string[]; // the 3 delivery dates of `periodId`, in date order
let potatoOffer: string; // simple offer of `producerId`
let basket: string; // basket of `producerId`
let typeId: string;
let amapId: string;
let offerService: PeriodOfferService; // the same service as the app's, to start two requests at the same time

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);
const put = (path: string, body: unknown) => request(app).put(path).send(body as object);

const IN_FULL = { schedule: 'UPFRONT', instalments: 1 };

// A catalogue (US1): one simple offer and one basket for a producer.
async function catalogueFor(pid: string, suffix: string) {
  const product = (
    await post(`/api/producers/${pid}/products`, { name: `Potato ${suffix}`, description: 'Waxy', photoUrl: PHOTO, typeId, unit: 'KG' })
  ).body.id;
  const offer = (
    await post(`/api/producers/${pid}/simple-offers`, { productId: product, packaging: { amount: 1, unit: 'KG' }, referencePrice: { cents: 180 } })
  ).body.id;
  const basketId = (
    await post(`/api/producers/${pid}/baskets`, {
      name: `Farm basket ${suffix}`,
      description: 'Seasonal',
      photoUrl: PHOTO,
      referencePrice: { cents: 1600 },
      composition: [{ productId: product, quantity: { amount: 2, unit: 'KG' } }],
    })
  ).body.id;
  return { offer, basketId };
}

// A period (US2) with delivery dates, opened. Producers are told by a fake directory and mailer.
async function openPeriod(dates: string[], start = '2027-01-01', end = '2027-06-30') {
  const period = (await post(`/api/amaps/${amapId}/subscription-periods`, { start, end })).body.id as string;
  const ids: string[] = [];
  for (const date of dates) ids.push((await post(`/api/subscription-periods/${period}/delivery-dates`, { date })).body.id);
  const opened = await post(`/api/subscription-periods/${period}/opening`, {});
  expect(opened.status).toBe(200);
  return { period, ids };
}

const offerBody = (overrides: object = {}) => ({
  periodId,
  lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [dateIds[0], dateIds[1]] }],
  paymentOptions: [IN_FULL],
  ...overrides,
});

beforeEach(async () => {
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const directory = { ready: true, activeProducersOf: async () => [] };
  const email = { send: async () => {} };
  offerService = new PeriodOfferService(new InMemoryPeriodOfferRepository(), catalogueRepository, periodRepository, supplyRepository);
  app = createApp({
    authenticator: openAccess,
    catalogue: new CatalogueService(catalogueRepository),
    periods: new SubscriptionPeriodService(periodRepository, directory, email),
    periodOffers: offerService,
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
  });

  producerId = (await post('/api/producers', { name: 'BioGoods' })).body.id;
  otherProducerId = (await post('/api/producers', { name: 'Quinta da Serrinha' })).body.id;
  const family = (await post('/api/product-families', { name: 'Vegetables' })).body.id;
  typeId = (await post('/api/product-types', { name: 'Tubers', familyId: family })).body.id;
  ({ offer: potatoOffer, basketId: basket } = await catalogueFor(producerId, 'A'));
  amapId = (await post('/api/amaps', { name: 'AMAP Porto' })).body.id;
  // Both producers supply the AMAP (proposal P6): only active suppliers can offer in its periods.
  // T7 (FR-08): the AMAP invites each farm and the farm accepts
  for (const pid of [producerId, otherProducerId]) {
    await put(`/api/amaps/${amapId}/producers/${pid}`, { status: 'INVITED' });
    await put(`/api/producers/${pid}/amaps/${amapId}`, { status: 'ACTIVE' });
  }
  ({ period: periodId, ids: dateIds } = await openPeriod(['2027-01-12', '2027-02-09', '2027-03-09']));
});

describe('AC1 create: a producer creates its offer for an open period, choosing delivery dates of that period', () => {
  it('creates the offer: 201, Location, and the chosen dates in date order', async () => {
    const res = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [dateIds[2], dateIds[0]] }] }),
    );
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/producers/${producerId}/period-offers/${res.body.id}`);
    expect(res.body).toMatchObject({ producerId, periodId });
    expect(res.body.lines).toEqual([{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [dateIds[0], dateIds[2]] }]);
  });

  it('refuses a delivery date that belongs to another period (422)', async () => {
    const other = await openPeriod(['2027-08-10'], '2027-07-01', '2027-12-31');
    const res = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [other.ids[0]] }] }),
    );
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('DATE_NOT_IN_PERIOD');
  });
});

describe('AC2 catalogue items: the producer picks its own simple offers and baskets, each on chosen dates', () => {
  it('accepts a simple offer and a basket on different dates', async () => {
    const res = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({
        lines: [
          { offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [dateIds[0]] },
          { offerKind: 'composite', offerId: basket, deliveryDateIds: [dateIds[0], dateIds[1], dateIds[2]] },
        ],
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body.lines.map((l: { offerKind: string }) => l.offerKind)).toEqual(['simple', 'composite']);
    expect(res.body.lines[1].deliveryDateIds).toEqual(dateIds);
  });

  it('requires at least one line, at least one date per line, a known kind', async () => {
    const none = await post(`/api/producers/${producerId}/period-offers`, offerBody({ lines: [] }));
    expect(none.body.error.code).toBe('EMPTY_OFFER');
    const noDates = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [] }] }),
    );
    expect(noDates.body.error.code).toBe('NO_DELIVERY_DATES');
    const badKind = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'bundle', offerId: potatoOffer, deliveryDateIds: [dateIds[0]] }] }),
    );
    expect(badKind.status).toBe(422);
    expect(badKind.body.error.code).toBe('INVALID_FIELD');
  });
});

describe('AC3 payment options: at least one, each saying when the co-producer pays (upfront, monthly in instalments, at each delivery)', () => {
  it('accepts several options, in full and in instalments, and gives each an id', async () => {
    const res = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ paymentOptions: [IN_FULL, { schedule: 'MONTHLY', instalments: 6 }, { schedule: 'PER_DELIVERY' }] }),
    );
    expect(res.status).toBe(201);
    expect(res.body.paymentOptions).toEqual([
      { id: expect.any(String), schedule: 'UPFRONT', instalments: 1 },
      { id: expect.any(String), schedule: 'MONTHLY', instalments: 6 },
      { id: expect.any(String), schedule: 'PER_DELIVERY', instalments: 1 },
    ]);
  });

  it('refuses an offer without payment options (422)', async () => {
    const res = await post(`/api/producers/${producerId}/period-offers`, offerBody({ paymentOptions: [] }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NO_PAYMENT_OPTION');
  });

  it.each([[0], [-1], [1], [1.5], ['3']])('refuses %s monthly instalments (2 or more)', async (instalments) => {
    const res = await post(`/api/producers/${producerId}/period-offers`, offerBody({ paymentOptions: [{ schedule: 'MONTHLY', instalments }] }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_INSTALMENTS');
  });

  it('D18: refuses more monthly instalments than fit between the first delivery and the end of the period', async () => {
    // Period 01/01 to 30/06/2027, first delivery 12/01: instalments on 12/01, 12/02 ... 12/06 fit (6), a 7th would not.
    const six = await post(`/api/producers/${producerId}/period-offers`, offerBody({ paymentOptions: [{ schedule: 'MONTHLY', instalments: 6 }] }));
    expect(six.status).toBe(201);
    const other = await openPeriod(['2027-08-10'], '2027-07-01', '2027-12-31'); // 10/08 to 10/12 fit: 5
    const seven = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ periodId: other.period, lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: other.ids }], paymentOptions: [{ schedule: 'MONTHLY', instalments: 6 }] }),
    );
    expect(seven.status).toBe(422);
    expect(seven.body.error.code).toBe('INSTALMENTS_AFTER_PERIOD');
    expect(seven.body.error.message).toContain('at most 5');
  });

  it('refuses an unknown schedule, instalments when paying upfront, and the same option twice', async () => {
    const unknown = await post(`/api/producers/${producerId}/period-offers`, offerBody({ paymentOptions: [{ schedule: 'MB Way', instalments: 1 }] }));
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.code).toBe('INVALID_SCHEDULE');
    const split = await post(`/api/producers/${producerId}/period-offers`, offerBody({ paymentOptions: [{ schedule: 'UPFRONT', instalments: 3 }] }));
    expect(split.body.error.code).toBe('INVALID_INSTALMENTS');
    const twice = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ paymentOptions: [IN_FULL, { schedule: 'UPFRONT' }] }),
    );
    expect(twice.body.error.code).toBe('DUPLICATE_PAYMENT_OPTION');
  });
});

describe('AC4 one offer per producer and period', () => {
  it('refuses a second offer of the same producer in the same period (409)', async () => {
    expect((await post(`/api/producers/${producerId}/period-offers`, offerBody())).status).toBe(201);
    const again = await post(`/api/producers/${producerId}/period-offers`, offerBody());
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('OFFER_ALREADY_EXISTS');
  });

  // Code review P2: two HTTP requests to the test server run one after the other, so the second stops at the
  // service's own check. On the service both pass that check and reach the repository's guard.
  it('keeps one offer when the same producer creates it twice at the same time', async () => {
    const input = offerBody();
    const results = await Promise.allSettled([offerService.create(producerId, input), offerService.create(producerId, input)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason.code).toBe('OFFER_ALREADY_EXISTS');
    expect(await offerService.list(producerId, periodId)).toHaveLength(1);
  });

  it('lets another producer offer in the same period, and the same producer in another period', async () => {
    await post(`/api/producers/${producerId}/period-offers`, offerBody());
    const { offer } = await catalogueFor(otherProducerId, 'B');
    const other = await post(
      `/api/producers/${otherProducerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'simple', offerId: offer, deliveryDateIds: [dateIds[0]] }] }),
    );
    expect(other.status).toBe(201);
    const later = await openPeriod(['2027-08-10'], '2027-07-01', '2027-12-31');
    const second = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ periodId: later.period, lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [later.ids[0]] }] }),
    );
    expect(second.status).toBe(201);
  });
});

describe('AC5 nothing foreign or repeated: own catalogue, existing period, no duplicates', () => {
  it('refuses another producer\'s simple offer and basket (422)', async () => {
    const { offer, basketId } = await catalogueFor(otherProducerId, 'B');
    for (const line of [
      { offerKind: 'simple', offerId: offer, deliveryDateIds: [dateIds[0]] },
      { offerKind: 'composite', offerId: basketId, deliveryDateIds: [dateIds[0]] },
    ]) {
      const res = await post(`/api/producers/${producerId}/period-offers`, offerBody({ lines: [line] }));
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('UNKNOWN_OFFER');
    }
  });

  it('refuses a basket id given as a simple offer, and the other way round', async () => {
    const asSimple = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'simple', offerId: basket, deliveryDateIds: [dateIds[0]] }] }),
    );
    expect(asSimple.body.error.code).toBe('UNKNOWN_OFFER');
    const asBasket = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ offerKind: 'composite', offerId: potatoOffer, deliveryDateIds: [dateIds[0]] }] }),
    );
    expect(asBasket.body.error.code).toBe('UNKNOWN_OFFER');
  });

  it('refuses the same item twice and the same date twice in one line', async () => {
    const line = { offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [dateIds[0]] };
    const twice = await post(`/api/producers/${producerId}/period-offers`, offerBody({ lines: [line, line] }));
    expect(twice.body.error.code).toBe('DUPLICATE_LINE');
    const sameDate = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ lines: [{ ...line, deliveryDateIds: [dateIds[0], dateIds[0]] }] }),
    );
    expect(sameDate.body.error.code).toBe('DUPLICATE_DATE');
  });

  it('returns 404 for an unknown period or producer and 422 when the period is missing', async () => {
    expect((await post(`/api/producers/${producerId}/period-offers`, offerBody({ periodId: 'nope' }))).status).toBe(404);
    expect((await post('/api/producers/nope/period-offers', offerBody())).status).toBe(404);
    const missing = await post(`/api/producers/${producerId}/period-offers`, { lines: offerBody().lines, paymentOptions: [IN_FULL] });
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('INVALID_FIELD');
  });
});

describe('AC6 the period must be open', () => {
  it('refuses an offer in a period that is still a draft (409)', async () => {
    const draft = (await post(`/api/amaps/${amapId}/subscription-periods`, { start: '2027-07-01', end: '2027-12-31' })).body.id;
    const date = (await post(`/api/subscription-periods/${draft}/delivery-dates`, { date: '2027-08-10' })).body.id;
    const res = await post(
      `/api/producers/${producerId}/period-offers`,
      offerBody({ periodId: draft, lines: [{ offerKind: 'simple', offerId: potatoOffer, deliveryDateIds: [date] }] }),
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_NOT_OPEN');
  });
});

describe('AC7 edit: while the period is open the producer changes its lines and payment options', () => {
  it('replaces the lines and the payment options and keeps the id and the period', async () => {
    const created = (await post(`/api/producers/${producerId}/period-offers`, offerBody())).body;
    const res = await put(`/api/producers/${producerId}/period-offers/${created.id}`, {
      lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: [dateIds[2]] }],
      paymentOptions: [{ schedule: 'PER_DELIVERY', instalments: 1 }, { schedule: 'MONTHLY', instalments: 3 }],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.id, periodId, producerId });
    expect(res.body.lines).toEqual([{ offerKind: 'composite', offerId: basket, deliveryDateIds: [dateIds[2]] }]);
    expect(res.body.paymentOptions).toHaveLength(2);
    const read = await request(app).get(`/api/producers/${producerId}/period-offers/${created.id}`);
    expect(read.body.lines).toHaveLength(1);
  });

  it('applies the same validation as creation and refuses to move the offer to another period', async () => {
    const created = (await post(`/api/producers/${producerId}/period-offers`, offerBody())).body;
    const bad = await put(`/api/producers/${producerId}/period-offers/${created.id}`, { lines: [], paymentOptions: [IN_FULL] });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('EMPTY_OFFER');
    const moved = await put(`/api/producers/${producerId}/period-offers/${created.id}`, offerBody({ periodId: 'another' }));
    expect(moved.status).toBe(422);
    expect(moved.body.error.code).toBe('INVALID_FIELD');
    // sending the offer back with its own period (as the body of a GET) is accepted
    const same = await put(`/api/producers/${producerId}/period-offers/${created.id}`, offerBody({ paymentOptions: [{ schedule: 'MONTHLY', instalments: 2 }] }));
    expect(same.status).toBe(200);
    expect(same.body.paymentOptions).toMatchObject([{ schedule: 'MONTHLY', instalments: 2 }]);
  });

  it('does not let a producer edit another producer\'s offer (404)', async () => {
    const created = (await post(`/api/producers/${producerId}/period-offers`, offerBody())).body;
    const res = await put(`/api/producers/${otherProducerId}/period-offers/${created.id}`, offerBody());
    expect(res.status).toBe(404);
    expect((await put(`/api/producers/${producerId}/period-offers/unknown`, offerBody())).status).toBe(404);
  });
});

describe('AC8 read: a producer lists and reads only its own offers', () => {
  it('lists its offers, filtered by period, and reads one by id', async () => {
    const created = (await post(`/api/producers/${producerId}/period-offers`, offerBody())).body;
    const { offer } = await catalogueFor(otherProducerId, 'B');
    await post(`/api/producers/${otherProducerId}/period-offers`, offerBody({ lines: [{ offerKind: 'simple', offerId: offer, deliveryDateIds: [dateIds[0]] }] }));

    const all = await request(app).get(`/api/producers/${producerId}/period-offers`);
    expect(all.body).toHaveLength(1);
    expect(all.body[0].id).toBe(created.id);
    const byPeriod = await request(app).get(`/api/producers/${producerId}/period-offers?periodId=${periodId}`);
    expect(byPeriod.body).toHaveLength(1);
    const nothing = await request(app).get(`/api/producers/${producerId}/period-offers?periodId=${(await openPeriod(['2027-08-10'], '2027-07-01', '2027-12-31')).period}`);
    expect(nothing.body).toEqual([]);
    expect((await request(app).get(`/api/producers/${producerId}/period-offers/${created.id}`)).status).toBe(200);
  });

  it('returns 404 for another producer\'s offer, an unknown offer and an unknown period filter', async () => {
    const created = (await post(`/api/producers/${producerId}/period-offers`, offerBody())).body;
    expect((await request(app).get(`/api/producers/${otherProducerId}/period-offers/${created.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/producers/${producerId}/period-offers/unknown`)).status).toBe(404);
    expect((await request(app).get(`/api/producers/${producerId}/period-offers?periodId=nope`)).status).toBe(404);
    expect((await request(app).get('/api/producers/nope/period-offers')).status).toBe(404);
  });
});

describe('AC9 REST behaviour', () => {
  it('returns 400 for a malformed JSON body', async () => {
    const res = await request(app).post(`/api/producers/${producerId}/period-offers`).set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });
});
