import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import type { EmailMessage } from '../src/domain/notification.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { SupplyProducerDirectory } from '../src/notifications/supplyProducerDirectory.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';
import { openAccess } from './openAccess.js';

// Proposal P6 (US2 step 5b, decided by Bruno on 09/12): Producer "supplies" AMAP, many-to-many, with `active` per
// link; the farm's contact email is optional. The real producer directory is used here (in memory), with a fake
// email sender that records what would be sent.

let app: ReturnType<typeof createApp>;
let sent: EmailMessage[];
let failingAddress: string | undefined;
let amapId: string;
let otherAmapId: string;

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);
const put = (path: string, body: unknown) => request(app).put(path).send(body as object);
const patch = (path: string, body: unknown) => request(app).patch(path).send(body as object);
const newProducer = async (name: string, email?: string | null) =>
  (await post('/api/producers', email === undefined ? { name } : { name, email })).body.id as string;
const amapSide = (amap: string, producer: string, body: object) => put(`/api/amaps/${amap}/producers/${producer}`, body);
const farmSide = (amap: string, producer: string, body: object) => put(`/api/producers/${producer}/amaps/${amap}`, body);
// T7 (FR-08): an active supplier was invited by the AMAP and accepted; `{ active: false }` then makes it inactive.
async function supply(amap: string, producer: string, body: { active?: boolean } = {}) {
  const invited = await amapSide(amap, producer, { status: 'INVITED' });
  if (invited.status !== 201) return invited;
  const accepted = await farmSide(amap, producer, { status: 'ACTIVE' });
  return body.active === false ? amapSide(amap, producer, { status: 'INACTIVE' }) : accepted;
}

async function draftPeriod(amap: string) {
  const id = (await post(`/api/amaps/${amap}/subscription-periods`, { start: '2027-01-01', end: '2027-06-30' })).body.id;
  await post(`/api/subscription-periods/${id}/delivery-dates`, { date: '2027-01-12' });
  return id as string;
}
const open = (periodId: string) => request(app).post(`/api/subscription-periods/${periodId}/opening`).send();

beforeEach(async () => {
  sent = [];
  failingAddress = undefined;
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const email = {
    send: async (m: EmailMessage) => {
      if (m.to === failingAddress) throw new Error('mailbox unavailable');
      sent.push(m);
    },
  };
  app = createApp({
    authenticator: openAccess,
    catalogue: new CatalogueService(catalogueRepository),
    periods: new SubscriptionPeriodService(
      periodRepository,
      new SupplyProducerDirectory(supplyRepository, catalogueRepository),
      email,
    ),
    periodOffers: new PeriodOfferService(
      new InMemoryPeriodOfferRepository(),
      catalogueRepository,
      periodRepository,
      supplyRepository,
    ),
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
  });
  amapId = (await post('/api/amaps', { name: 'AMAP Porto' })).body.id;
  otherAmapId = (await post('/api/amaps', { name: 'AMAP Braga' })).body.id;
});

describe("P6 producer email: the farm's optional contact address", () => {
  it('creates a producer with or without an email; without one it is null', async () => {
    const withEmail = await post('/api/producers', { name: 'BioGoods', email: ' biogoods@example.org ' });
    expect(withEmail.status).toBe(201);
    expect(withEmail.body).toEqual({ id: expect.any(String), name: 'BioGoods', email: 'biogoods@example.org', photoUrl: null });
    const without = await post('/api/producers', { name: 'Quinta da Serrinha' });
    expect(without.body.email).toBeNull();
  });

  it('refuses something that is not an email address (422)', async () => {
    for (const email of ['biogoods', 'a@b', 'a b@example.org', 42, '']) {
      const res = await post('/api/producers', { name: 'BioGoods', email });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_EMAIL');
    }
  });

  it('PATCH gives an existing producer an email, keeps the fields not sent, and null removes it', async () => {
    const id = await newProducer('Quinta da Serrinha');
    const set = await patch(`/api/producers/${id}`, { email: 'serrinha@example.org' });
    expect(set.status).toBe(200);
    expect(set.body).toEqual({ id, name: 'Quinta da Serrinha', email: 'serrinha@example.org', photoUrl: null });
    expect((await patch(`/api/producers/${id}`, { name: 'Serrinha' })).body.email).toBe('serrinha@example.org');
    expect((await patch(`/api/producers/${id}`, { email: null })).body).toEqual({ id, name: 'Serrinha', email: null, photoUrl: null });
    expect((await request(app).get(`/api/producers/${id}`)).body).toEqual({ id, name: 'Serrinha', email: null, photoUrl: null });
  });

  it('PATCH refuses a bad email or a blank name (422) and an unknown producer (404)', async () => {
    const id = await newProducer('BioGoods');
    expect((await patch(`/api/producers/${id}`, { email: 'not-an-email' })).status).toBe(422);
    expect((await patch(`/api/producers/${id}`, { name: '  ' })).status).toBe(422);
    expect((await patch('/api/producers/unknown', { email: 'x@example.org' })).status).toBe(404);
  });
});

describe("The farm's photo (FAIR screen, Bruno, 09/12): optional, an uploaded photo or an http(s) address", () => {
  it('is null by default, can be set and removed, and refuses anything else', async () => {
    const id = (await post('/api/producers', { name: 'Quinta Nova' })).body.id;
    expect((await request(app).get(`/api/producers/${id}`)).body.photoUrl).toBeNull();
    const photo = '/api/photos/0193d46b-0635-4dbc-9fe8-7f5ebf1538fe';
    const set = await patch(`/api/producers/${id}`, { photoUrl: photo });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ name: 'Quinta Nova', photoUrl: photo });
    expect((await patch(`/api/producers/${id}`, { email: 'nova@example.org' })).body.photoUrl).toBe(photo);
    expect((await patch(`/api/producers/${id}`, { photoUrl: null })).body.photoUrl).toBeNull();
    expect((await patch(`/api/producers/${id}`, { photoUrl: 'javascript:alert(1)' })).status).toBe(422);
  });
});

describe('P6 supplies: a producer supplies several AMAPs, and is active or not in each', () => {
  it('links a producer to an AMAP (201), then changes the link (200) without creating another', async () => {
    const producerId = await newProducer('BioGoods');
    const first = await amapSide(amapId, producerId, { status: 'INVITED' });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ producerId, amapId, status: 'INVITED', active: false, application: null, rejectionReason: null, rejectedAt: null });
    const accepted = await farmSide(amapId, producerId, { status: 'ACTIVE' });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ status: 'ACTIVE', active: true });
    const again = await amapSide(amapId, producerId, { status: 'INACTIVE' });
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ producerId, amapId, status: 'INACTIVE', active: false, application: null, rejectionReason: null, rejectedAt: null });
    expect((await request(app).get(`/api/amaps/${amapId}/producers`)).body).toHaveLength(1);
  });

  it("lists an AMAP's producers by name with their status, and a producer's AMAPs", async () => {
    const serrinha = await newProducer('Quinta da Serrinha', 'serrinha@example.org');
    const bio = await newProducer('BioGoods');
    await supply(amapId, serrinha);
    await supply(amapId, bio, { active: false });
    await supply(otherAmapId, serrinha);

    const producers = (await request(app).get(`/api/amaps/${amapId}/producers`)).body;
    expect(producers).toEqual([
      { producer: { id: bio, name: 'BioGoods', email: null, photoUrl: null }, status: 'INACTIVE', active: false, application: null, peopleWithAccount: 0, rejectionReason: null, rejectedAt: null },
      { producer: { id: serrinha, name: 'Quinta da Serrinha', email: 'serrinha@example.org', photoUrl: null }, status: 'ACTIVE', active: true, application: null, peopleWithAccount: 0, rejectionReason: null, rejectedAt: null },
    ]);
    const amaps = (await request(app).get(`/api/producers/${serrinha}/amaps`)).body;
    expect(amaps.map((a: { amap: { name: string } }) => a.amap.name)).toEqual(['AMAP Braga', 'AMAP Porto']);
  });

  it('refuses an unknown AMAP or producer (404) and a status that is not one of the link statuses (422)', async () => {
    const producerId = await newProducer('BioGoods');
    expect((await supply('unknown', producerId)).status).toBe(404);
    expect((await supply(amapId, 'unknown')).status).toBe(404);
    const bad = await amapSide(amapId, producerId, { status: 'yes' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_STATUS');
    expect((await request(app).get('/api/amaps/unknown/producers')).status).toBe(404);
    expect((await request(app).get('/api/producers/unknown/amaps')).status).toBe(404);
  });
});

describe('US2 AC4 with the real producer list (step 5b): opening emails the active suppliers of that AMAP only', () => {
  it('the producers can be notified, so opening is allowed (code review D1 no longer blocks it)', async () => {
    expect((await request(app).get('/api/notifications/status')).body).toEqual({ ready: true });
  });

  it('emails active suppliers of this AMAP, not inactive ones nor those of another AMAP', async () => {
    const serrinha = await newProducer('Quinta da Serrinha', 'serrinha@example.org');
    const bio = await newProducer('BioGoods', 'biogoods@example.org');
    const stopped = await newProducer('Old Farm', 'old@example.org');
    const braga = await newProducer('Braga Farm', 'braga@example.org');
    await supply(amapId, serrinha);
    await supply(amapId, bio);
    await supply(amapId, stopped, { active: false });
    await supply(otherAmapId, braga);

    const res = await open(await draftPeriod(amapId));
    expect(res.status).toBe(200);
    expect(res.body.notifications).toEqual([
      { producerId: bio, producerName: 'BioGoods', channel: 'EMAIL', status: 'SENT' },
      { producerId: serrinha, producerName: 'Quinta da Serrinha', channel: 'EMAIL', status: 'SENT' },
    ]);
    expect(sent.map((m) => m.to)).toEqual(['biogoods@example.org', 'serrinha@example.org']);
  });

  it('a supplier with no email is reported as FAILED (NO_EMAIL_ADDRESS); a send error as SEND_ERROR', async () => {
    const noEmail = await newProducer('BioGoods');
    const failing = await newProducer('Quinta da Serrinha', 'serrinha@example.org');
    await supply(amapId, noEmail);
    await supply(amapId, failing);
    failingAddress = 'serrinha@example.org';

    const res = await open(await draftPeriod(amapId));
    expect(res.status).toBe(200);
    expect(res.body.period.status).toBe('OPEN');
    expect(res.body.notifications).toEqual([
      { producerId: noEmail, producerName: 'BioGoods', channel: 'EMAIL', status: 'FAILED', reason: 'NO_EMAIL_ADDRESS' },
      { producerId: failing, producerName: 'Quinta da Serrinha', channel: 'EMAIL', status: 'FAILED', reason: 'SEND_ERROR' },
    ]);
    expect(sent).toEqual([]);
  });

  it('an AMAP with no suppliers opens its period and notifies nobody', async () => {
    const res = await open(await draftPeriod(amapId));
    expect(res.status).toBe(200);
    expect(res.body.notifications).toEqual([]);
  });
});

describe('US3 with P6: only an active supplier of the AMAP can make or change an offer in its period', () => {
  let producerId: string;
  let periodId: string;
  let dateId: string;
  let simpleOffer: string;

  const offerBody = () => ({
    periodId,
    lines: [{ offerKind: 'simple', offerId: simpleOffer, deliveryDateIds: [dateId] }],
    paymentOptions: [{ schedule: 'UPFRONT', instalments: 1 }],
  });

  beforeEach(async () => {
    producerId = await newProducer('BioGoods', 'biogoods@example.org');
    const family = (await post('/api/product-families', { name: 'Vegetables' })).body.id;
    const typeId = (await post('/api/product-types', { name: 'Tubers', familyId: family })).body.id;
    const product = (
      await post(`/api/producers/${producerId}/products`, {
        name: 'Potato',
        description: 'Waxy',
        photoUrl: 'https://example.org/photo.jpg',
        typeId,
        unit: 'KG',
      })
    ).body.id;
    simpleOffer = (
      await post(`/api/producers/${producerId}/simple-offers`, {
        productId: product,
        packaging: { amount: 1, unit: 'KG' },
        referencePrice: { cents: 180 },
      })
    ).body.id;
    periodId = await draftPeriod(amapId);
    dateId = (await request(app).get(`/api/subscription-periods/${periodId}`)).body.deliveryDates[0].id;
    await open(periodId);
  });

  it('refuses a producer that does not supply the AMAP, or supplies another AMAP only (403)', async () => {
    const res = await post(`/api/producers/${producerId}/period-offers`, offerBody());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_AN_AMAP_SUPPLIER');
    await supply(otherAmapId, producerId);
    expect((await post(`/api/producers/${producerId}/period-offers`, offerBody())).status).toBe(403);
  });

  it('accepts an active supplier (201) and refuses it once inactive, also for changes (403)', async () => {
    await supply(amapId, producerId);
    const created = await post(`/api/producers/${producerId}/period-offers`, offerBody());
    expect(created.status).toBe(201);

    await amapSide(amapId, producerId, { status: 'INACTIVE' });
    const changed = await put(`/api/producers/${producerId}/period-offers/${created.body.id}`, offerBody());
    expect(changed.status).toBe(403);
    expect(changed.body.error.code).toBe('NOT_AN_AMAP_SUPPLIER');
  });
});
