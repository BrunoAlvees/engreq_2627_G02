import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { EmailMessage, ProducerContact } from '../src/domain/notification.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { openAccess } from './openAccess.js';

// US2: "As an AMAP Manager I want to define a subscription period (...) with start and end dates (...)".
// Each test is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us2-subscription-period.md
// AC5 (only the AMAP's manager) waits for authentication (T6).

let app: ReturnType<typeof createApp>;
let service: SubscriptionPeriodService;
let amapId: string;
// Fakes for the producer list and the email sender (the real ones come in step 5b).
let producersByAmap: Record<string, ProducerContact[]>;
let sent: EmailMessage[];
let failingAddress: string | undefined;
let producersReady: boolean;
let producerLookupFails: boolean;

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);
const newPeriod = (id: string, start: unknown, end: unknown) => post(`/api/amaps/${id}/subscription-periods`, { start, end });
const addDate = (periodId: string, date: unknown) => post(`/api/subscription-periods/${periodId}/delivery-dates`, { date });
const open = (periodId: string) => request(app).post(`/api/subscription-periods/${periodId}/opening`).send();

beforeEach(async () => {
  producersByAmap = {};
  sent = [];
  failingAddress = undefined;
  producersReady = true;
  producerLookupFails = false;
  const producers = {
    get ready() {
      return producersReady;
    },
    activeProducersOf: async (id: string) => {
      if (producerLookupFails) throw new Error('producer table unavailable');
      return producersByAmap[id] ?? [];
    },
  };
  const email = {
    send: async (m: EmailMessage) => {
      if (m.to === failingAddress) throw new Error('mailbox unavailable');
      sent.push(m);
    },
  };
  service = new SubscriptionPeriodService(new InMemorySubscriptionPeriodRepository(), producers, email);
  app = createApp({ periods: service, authenticator: openAccess });
  amapId = (await post('/api/amaps', { name: 'AMAP Porto' })).body.id;
});

describe('AC1 create: the manager creates a period with start and end dates, as draft', () => {
  it('creates a six-month period: 201, Location, dates as YYYY-MM-DD, status DRAFT', async () => {
    const res = await newPeriod(amapId, '2027-01-01', '2027-06-30');
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/subscription-periods/${res.body.id}`);
    expect(res.body).toEqual({ id: expect.any(String), amapId, start: '2027-01-01', end: '2027-06-30', status: 'DRAFT', deliveryDates: [] });
  });

  it('refuses an end date equal to or before the start date (422)', async () => {
    for (const [start, end] of [
      ['2027-06-30', '2027-01-01'],
      ['2027-01-01', '2027-01-01'],
    ]) {
      const res = await newPeriod(amapId, start, end);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_DATE_RANGE');
    }
  });

  it('refuses missing, malformed or impossible dates (422)', async () => {
    for (const [start, end] of [
      [undefined, '2027-06-30'],
      ['2027-01-01', undefined],
      ['01/01/2027', '2027-06-30'],
      ['2027-02-30', '2027-06-30'],
      [20270101, '2027-06-30'],
    ]) {
      const res = await newPeriod(amapId, start, end);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_DATE');
    }
  });

  it('refuses a period for an unknown AMAP (404)', async () => {
    const res = await newPeriod('no-such-amap', '2027-01-01', '2027-06-30');
    expect(res.status).toBe(404);
  });

  it('answers 400 to malformed JSON', async () => {
    const res = await request(app)
      .post(`/api/amaps/${amapId}/subscription-periods`)
      .set('Content-Type', 'application/json')
      .send('{"start": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('AC6 list and see: the periods of an AMAP, by start date, kept apart from other AMAPs (NFR-22)', () => {
  it('lists only this AMAP periods, ordered by start date', async () => {
    const other = (await post('/api/amaps', { name: 'AMAP Lisboa' })).body.id;
    await newPeriod(amapId, '2027-07-01', '2027-12-31');
    await newPeriod(amapId, '2027-01-01', '2027-06-30');
    await newPeriod(other, '2027-01-01', '2027-03-31');

    const res = await request(app).get(`/api/amaps/${amapId}/subscription-periods`);
    expect(res.status).toBe(200);
    expect(res.body.map((p: { start: string }) => p.start)).toEqual(['2027-01-01', '2027-07-01']);
    expect(res.body.every((p: { amapId: string }) => p.amapId === amapId)).toBe(true);
  });

  it('shows one period by id, and 404 for an unknown one', async () => {
    const created = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body;
    const res = await request(app).get(`/api/subscription-periods/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(created);

    expect((await request(app).get('/api/subscription-periods/unknown')).status).toBe(404);
    expect((await request(app).get('/api/amaps/unknown/subscription-periods')).status).toBe(404);
  });
});

describe('AC2 delivery dates: the manager adds delivery dates inside a draft period', () => {
  let periodId: string;
  beforeEach(async () => {
    periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
  });

  it('adds a date: 201, Location, and the period shows it', async () => {
    const res = await addDate(periodId, '2027-01-05');
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/subscription-periods/${periodId}/delivery-dates/${res.body.id}`);
    expect(res.body).toEqual({ id: expect.any(String), periodId, date: '2027-01-05' });

    const period = await request(app).get(`/api/subscription-periods/${periodId}`);
    expect(period.body.deliveryDates).toEqual([res.body]);
  });

  it('accepts the first and the last day of the period (both included)', async () => {
    expect((await addDate(periodId, '2027-01-01')).status).toBe(201);
    expect((await addDate(periodId, '2027-06-30')).status).toBe(201);
  });

  it('refuses a date before or after the period (422)', async () => {
    for (const date of ['2026-12-31', '2027-07-01']) {
      const res = await addDate(periodId, date);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('DATE_OUTSIDE_PERIOD');
    }
  });

  it('refuses a missing or impossible date (422) and an unknown period (404)', async () => {
    expect((await addDate(periodId, undefined)).body.error.code).toBe('INVALID_DATE');
    expect((await addDate(periodId, '2027-02-29')).body.error.code).toBe('INVALID_DATE');
    expect((await addDate('unknown', '2027-01-05')).status).toBe(404);
  });

  it('removes a date while the period is a draft (204); unknown date (404)', async () => {
    const date = (await addDate(periodId, '2027-01-05')).body;
    const res = await request(app).delete(`/api/subscription-periods/${periodId}/delivery-dates/${date.id}`);
    expect(res.status).toBe(204);
    expect((await request(app).get(`/api/subscription-periods/${periodId}/delivery-dates`)).body).toEqual([]);
    expect((await request(app).delete(`/api/subscription-periods/${periodId}/delivery-dates/${date.id}`)).status).toBe(404);
  });

  it('a date of another period cannot be removed through this period (404, review P3)', async () => {
    const other = (await newPeriod(amapId, '2027-07-01', '2027-12-31')).body.id;
    const date = (await addDate(other, '2027-07-06')).body;
    expect((await request(app).delete(`/api/subscription-periods/${periodId}/delivery-dates/${date.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/subscription-periods/${other}/delivery-dates`)).body).toHaveLength(1);
  });
});

describe('AC3 no duplicates: the same delivery date cannot be added twice to the same period', () => {
  it('refuses the second time (409), but another AMAP period may use the same date', async () => {
    const first = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    // Another AMAP: periods of the same AMAP cannot overlap (Q-US2-3).
    const other = (await post('/api/amaps', { name: 'AMAP Lisboa' })).body.id;
    const second = (await newPeriod(other, '2027-01-01', '2027-03-31')).body.id;
    expect((await addDate(first, '2027-01-05')).status).toBe(201);

    const again = await addDate(first, '2027-01-05');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DUPLICATE_DELIVERY_DATE');
    expect((await addDate(second, '2027-01-05')).status).toBe(201);
  });
});

describe('AC3 no duplicates at the same time: the storage refuses the second one (review P5)', () => {
  // Called on the service, for the same reason as the AC7 test with two openings.
  it('the same date added twice at once: one succeeds, the other gets 409, one date stored', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    const add = () => service.addDeliveryDate(periodId, { date: '2027-01-05' });
    const results = await Promise.allSettled([add(), add()]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toMatchObject({ status: 409, code: 'DUPLICATE_DELIVERY_DATE' });
    expect((await request(app).get(`/api/subscription-periods/${periodId}/delivery-dates`)).body).toHaveLength(1);
  });
});

describe('AC5 change (review D2): the manager corrects or deletes a draft period', () => {
  let periodId: string;
  const patch = (id: string, body: unknown) => request(app).patch(`/api/subscription-periods/${id}`).send(body as object);
  const remove = (id: string) => request(app).delete(`/api/subscription-periods/${id}`);
  beforeEach(async () => {
    periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    await addDate(periodId, '2027-03-02');
  });

  it('changes the end (or the start) of a draft period (200)', async () => {
    const res = await patch(periodId, { end: '2027-07-31' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ start: '2027-01-01', end: '2027-07-31', status: 'DRAFT' });
    expect((await patch(periodId, { start: '2027-02-01' })).body.start).toBe('2027-02-01');
  });

  it('refuses a range that leaves a delivery date outside (422), an invalid range (422) and no field (422)', async () => {
    const outside = await patch(periodId, { end: '2027-02-28' });
    expect(outside.status).toBe(422);
    expect(outside.body.error.code).toBe('DATE_OUTSIDE_PERIOD');
    expect((await patch(periodId, { start: '2027-12-01' })).body.error.code).toBe('INVALID_DATE_RANGE');
    expect((await patch(periodId, {})).status).toBe(422);
    expect((await request(app).get(`/api/subscription-periods/${periodId}`)).body.end).toBe('2027-06-30');
  });

  it('deletes a draft period and its dates (204); then 404', async () => {
    expect((await remove(periodId)).status).toBe(204);
    expect((await request(app).get(`/api/subscription-periods/${periodId}`)).status).toBe(404);
    expect((await request(app).get(`/api/amaps/${amapId}/subscription-periods`)).body).toEqual([]);
    expect((await remove(periodId)).status).toBe(404);
  });

  it('an open period can be neither changed nor deleted (409)', async () => {
    await open(periodId);
    const changed = await patch(periodId, { end: '2027-07-31' });
    expect(changed.status).toBe(409);
    expect(changed.body.error.code).toBe('PERIOD_NOT_DRAFT');
    expect((await remove(periodId)).status).toBe(409);
  });
});

describe('Q-US2-3 no overlap (Liane, 09/12): the periods of one AMAP never share a day', () => {
  it('accepts back-to-back periods covering the year (31/03 then 01/04)', async () => {
    for (const [start, end] of [
      ['2027-01-01', '2027-03-31'],
      ['2027-04-01', '2027-06-30'],
      ['2027-07-01', '2027-09-30'],
      ['2027-10-01', '2027-12-31'],
    ]) {
      expect((await newPeriod(amapId, start, end)).status).toBe(201);
    }
  });

  it('refuses a new period that shares a day with another one of the same AMAP (409), inside or around it', async () => {
    await newPeriod(amapId, '2027-01-01', '2027-03-31');
    for (const [start, end] of [
      ['2027-03-31', '2027-06-30'], // shares the last day
      ['2026-12-01', '2027-01-01'], // shares the first day
      ['2027-02-01', '2027-02-28'], // inside
      ['2026-12-01', '2027-04-30'], // around
    ]) {
      const res = await newPeriod(amapId, start, end);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PERIOD_OVERLAP');
    }
    expect((await request(app).get(`/api/amaps/${amapId}/subscription-periods`)).body).toHaveLength(1);
  });

  it('another AMAP may have a period on the same days (NFR-22)', async () => {
    await newPeriod(amapId, '2027-01-01', '2027-03-31');
    const other = (await post('/api/amaps', { name: 'AMAP Lisboa' })).body.id;
    expect((await newPeriod(other, '2027-01-01', '2027-03-31')).status).toBe(201);
  });

  it('a change of the end onto another period is refused (409); a period may shrink or grow without clashing with itself', async () => {
    const first = (await newPeriod(amapId, '2027-01-01', '2027-03-31')).body.id;
    await newPeriod(amapId, '2027-04-01', '2027-06-30');
    const patch = (body: unknown) => request(app).patch(`/api/subscription-periods/${first}`).send(body as object);

    const res = await patch({ end: '2027-04-15' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_OVERLAP');
    expect((await patch({ end: '2027-03-15' })).status).toBe(200);
    expect((await patch({ start: '2026-12-01', end: '2027-03-31' })).status).toBe(200);
  });

  it('a change of only the start back onto an earlier period is refused (409)', async () => {
    await newPeriod(amapId, '2027-01-01', '2027-03-31');
    const second = (await newPeriod(amapId, '2027-04-01', '2027-06-30')).body.id;

    const res = await request(app).patch(`/api/subscription-periods/${second}`).send({ start: '2027-03-15' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_OVERLAP');
  });

  it('an open period also blocks an overlapping new period (409); the next period after it is accepted', async () => {
    const current = (await newPeriod(amapId, '2027-01-01', '2027-03-31')).body.id;
    await addDate(current, '2027-01-05');
    expect((await open(current)).status).toBe(200);

    const res = await newPeriod(amapId, '2027-03-01', '2027-06-30');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_OVERLAP');
    expect((await newPeriod(amapId, '2027-04-01', '2027-06-30')).status).toBe(201);
  });
});

describe('AC6 delivery dates in the period: listed by date', () => {
  it('lists the dates in calendar order, whatever order they were added in', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    for (const date of ['2027-03-02', '2027-01-05', '2027-02-02']) await addDate(periodId, date);

    const dates = (await request(app).get(`/api/subscription-periods/${periodId}/delivery-dates`)).body;
    expect(dates.map((d: { date: string }) => d.date)).toEqual(['2027-01-05', '2027-02-02', '2027-03-02']);
    const list = (await request(app).get(`/api/amaps/${amapId}/subscription-periods`)).body;
    expect(list[0].deliveryDates).toEqual(dates);
  });
});

describe('AC4 notification: opening the period emails the active producers of that AMAP', () => {
  let periodId: string;
  beforeEach(async () => {
    periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    for (const date of ['2027-01-05', '2027-01-12']) await addDate(periodId, date);
    producersByAmap[amapId] = [
      { id: 'p1', name: 'BioGoods', email: 'biogoods@example.org' },
      { id: 'p2', name: 'Quinta da Serrinha', email: 'serrinha@example.org' },
    ];
    producersByAmap['other-amap'] = [{ id: 'p3', name: 'Other farm', email: 'other@example.org' }];
  });

  it('opens the period (status OPEN) and sends one email per producer of this AMAP only', async () => {
    const res = await open(periodId);
    expect(res.status).toBe(200);
    expect(res.body.period.status).toBe('OPEN');
    expect(res.body.notifications).toEqual([
      { producerId: 'p1', producerName: 'BioGoods', channel: 'EMAIL', status: 'SENT' },
      { producerId: 'p2', producerName: 'Quinta da Serrinha', channel: 'EMAIL', status: 'SENT' },
    ]);
    expect(sent.map((m) => m.to)).toEqual(['biogoods@example.org', 'serrinha@example.org']);
  });

  it("P6/T6: the farm's people get the same email as the farm, without repeated addresses", async () => {
    producersByAmap[amapId] = [
      { id: 'p1', name: 'BioGoods', email: 'biogoods@example.org', memberEmails: ['sofia@example.org', 'BioGoods@example.org'] },
      { id: 'p2', name: 'Quinta da Serrinha', email: null, memberEmails: ['daniel@example.org'] },
    ];
    const res = await open(periodId);
    expect(res.body.notifications.map((n: { status: string }) => n.status)).toEqual(['SENT', 'SENT']);
    expect(sent.map((m) => m.to)).toEqual(['biogoods@example.org, sofia@example.org', 'daniel@example.org']);
    expect((await request(app).get(`/api/subscription-periods/${periodId}`)).body.status).toBe('OPEN');
  });

  it('the email names the AMAP and gives the period and the delivery dates as dd/mm/yyyy', async () => {
    await open(periodId);
    const email = sent[0];
    expect(email.subject).toBe('AMAP Porto: novo período de subscrição de 01/01/2027 a 30/06/2027');
    expect(email.text).toContain('Olá BioGoods,');
    expect(email.text).toContain('- 05/01/2027\n- 12/01/2027');
  });

  it('a failed email is reported as FAILED; the others are sent and the period stays open', async () => {
    failingAddress = 'biogoods@example.org';
    const res = await open(periodId);
    expect(res.status).toBe(200);
    expect(res.body.notifications.map((n: { status: string }) => n.status)).toEqual(['FAILED', 'SENT']);
    expect(res.body.notifications[0].producerName).toBe('BioGoods'); // the manager knows whom to contact (review P1)
    expect(res.body.period.status).toBe('OPEN');
  });

  it('if the producers cannot be read, the opening fails and the period stays a draft (review P2)', async () => {
    producerLookupFails = true;
    expect((await open(periodId)).status).toBe(500);
    expect((await request(app).get(`/api/subscription-periods/${periodId}`)).body.status).toBe('DRAFT');
    expect(sent).toEqual([]);
  });

  it('refuses to open while producers cannot be notified yet (409, review D1); the status says so', async () => {
    producersReady = false;
    expect((await request(app).get('/api/notifications/status')).body).toEqual({ ready: false });
    const res = await open(periodId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOTIFICATIONS_NOT_READY');
    expect((await request(app).get(`/api/subscription-periods/${periodId}`)).body.status).toBe('DRAFT');
    expect(sent).toEqual([]);
    producersReady = true;
    expect((await request(app).get('/api/notifications/status')).body).toEqual({ ready: true });
  });

  it('refuses to open a period with no delivery dates (422, proposal P7) and an unknown period (404)', async () => {
    const empty = (await newPeriod(amapId, '2027-07-01', '2027-12-31')).body.id;
    const res = await open(empty);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NO_DELIVERY_DATES');
    expect(sent).toEqual([]);
    expect((await open('unknown')).status).toBe(404);
  });
});

describe('AC7 open period: it cannot be opened again and its delivery dates cannot be changed', () => {
  it('a second opening is refused (409) and sends no more emails', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    await addDate(periodId, '2027-01-05');
    producersByAmap[amapId] = [{ id: 'p1', name: 'BioGoods', email: 'biogoods@example.org' }];
    expect((await open(periodId)).status).toBe(200);

    const again = await open(periodId);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('PERIOD_ALREADY_OPEN');
    expect(sent).toHaveLength(1);
  });

  // Called on the service: two HTTP requests to the test server run one after the other, so only here do both
  // openings read the period as a draft before either one stores it (review P4).
  it('two openings at the same time: one succeeds, the other gets 409, one email per producer (review P4)', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    await addDate(periodId, '2027-01-05');
    producersByAmap[amapId] = [{ id: 'p1', name: 'BioGoods', email: 'biogoods@example.org' }];
    const results = await Promise.allSettled([service.openPeriod(periodId), service.openPeriod(periodId)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toMatchObject({ status: 409, code: 'PERIOD_ALREADY_OPEN' });
    expect(sent).toHaveLength(1);
  });

  it('refuses to add or remove a date once the period is open (409)', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    const date = (await addDate(periodId, '2027-01-05')).body;
    await open(periodId);

    const add = await addDate(periodId, '2027-01-12');
    expect(add.status).toBe(409);
    expect(add.body.error.code).toBe('PERIOD_NOT_DRAFT');
    const remove = await request(app).delete(`/api/subscription-periods/${periodId}/delivery-dates/${date.id}`);
    expect(remove.status).toBe(409);
  });
});

describe('AMAP (support for US2 until T6): an AMAP needs a name', () => {
  it('creates and lists AMAPs; refuses a blank name (422)', async () => {
    expect((await post('/api/amaps', { name: '  ' })).status).toBe(422);
    const res = await request(app).get('/api/amaps');
    expect(res.body).toEqual([{ id: amapId, name: 'AMAP Porto' }]);
  });
});

// D17 (subscription deadline, Bruno 10/12), fixes from Liane's review (12/12): the deadline stays before the first
// delivery, and only an explicit null removes it.
describe('D17 subscription deadline of a period: kept before the first delivery', () => {
  const setDeadline = (periodId: string, body: unknown) =>
    request(app).put(`/api/subscription-periods/${periodId}/subscription-deadline`).send(body as object);
  const draftWithDeadline = async () => {
    const id = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    await addDate(id, '2027-01-26');
    expect((await setDeadline(id, { date: '2027-01-20' })).body.subscriptionDeadline).toBe('2027-01-20');
    return id;
  };

  it('a delivery date on or before the deadline → 422 DELIVERY_NOT_AFTER_DEADLINE; after it → 201', async () => {
    const id = await draftWithDeadline();
    for (const date of ['2027-01-12', '2027-01-20']) {
      const res = await addDate(id, date);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('DELIVERY_NOT_AFTER_DEADLINE');
    }
    expect((await addDate(id, '2027-01-21')).status).toBe(201);
    const period = (await request(app).get(`/api/subscription-periods/${id}`)).body;
    expect(period.deliveryDates.map((d: { date: string }) => d.date)).toEqual(['2027-01-21', '2027-01-26']);
  });

  it('without a deadline, any date inside the period is still accepted', async () => {
    const id = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    expect((await addDate(id, '2027-01-02')).status).toBe(201);
  });

  it('a request without "date" (missing, wrong name or empty) → 422 and the deadline is kept; null removes it', async () => {
    const id = await draftWithDeadline();
    for (const body of [{}, { deadline: '2027-01-05' }, { date: '' }]) {
      const res = await setDeadline(id, body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_FIELD');
    }
    expect((await request(app).get(`/api/subscription-periods/${id}`)).body.subscriptionDeadline).toBe('2027-01-20');
    const removed = await setDeadline(id, { date: null });
    expect(removed.status).toBe(200);
    expect(removed.body.subscriptionDeadline).toBeUndefined();
  });
});
