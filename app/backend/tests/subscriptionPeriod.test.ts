import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';

// US2: "As an AMAP Manager I want to define a subscription period (...) with start and end dates (...)".
// Each test is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us2-subscription-period.md
// AC5 (only the AMAP's manager) waits for authentication (T6).

let app: ReturnType<typeof createApp>;
let repo: InMemorySubscriptionPeriodRepository;
let amapId: string;

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);
const newPeriod = (id: string, start: unknown, end: unknown) => post(`/api/amaps/${id}/subscription-periods`, { start, end });
const addDate = (periodId: string, date: unknown) => post(`/api/subscription-periods/${periodId}/delivery-dates`, { date });

beforeEach(async () => {
  repo = new InMemorySubscriptionPeriodRepository();
  app = createApp({ periods: new SubscriptionPeriodService(repo) });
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
});

describe('AC3 no duplicates: the same delivery date cannot be added twice to the same period', () => {
  it('refuses the second time (409), but another period may use the same date', async () => {
    const first = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    const second = (await newPeriod(amapId, '2027-01-01', '2027-03-31')).body.id;
    expect((await addDate(first, '2027-01-05')).status).toBe(201);

    const again = await addDate(first, '2027-01-05');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DUPLICATE_DELIVERY_DATE');
    expect((await addDate(second, '2027-01-05')).status).toBe(201);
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

describe('AC7 open period: its delivery dates cannot be changed', () => {
  // The "open" action is step 5; here the period is put in OPEN status directly in the repository.
  it('refuses to add or remove a date once the period is open (409)', async () => {
    const periodId = (await newPeriod(amapId, '2027-01-01', '2027-06-30')).body.id;
    const date = (await addDate(periodId, '2027-01-05')).body;
    await repo.setStatus(periodId, 'OPEN');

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
