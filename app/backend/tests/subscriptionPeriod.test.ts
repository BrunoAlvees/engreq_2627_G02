import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

// US2: "As an AMAP Manager I want to define a subscription period (...) with start and end dates (...)".
// Each test is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us2-subscription-period.md
// AC5 (only the AMAP's manager) waits for authentication (T6).

let app: ReturnType<typeof createApp>;
let amapId: string;

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);
const newPeriod = (id: string, start: unknown, end: unknown) => post(`/api/amaps/${id}/subscription-periods`, { start, end });

beforeEach(async () => {
  app = createApp();
  amapId = (await post('/api/amaps', { name: 'AMAP Porto' })).body.id;
});

describe('AC1 create: the manager creates a period with start and end dates, as draft', () => {
  it('creates a six-month period: 201, Location, dates as YYYY-MM-DD, status DRAFT', async () => {
    const res = await newPeriod(amapId, '2027-01-01', '2027-06-30');
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/subscription-periods/${res.body.id}`);
    expect(res.body).toEqual({ id: expect.any(String), amapId, start: '2027-01-01', end: '2027-06-30', status: 'DRAFT' });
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

describe('AMAP (support for US2 until T6): an AMAP needs a name', () => {
  it('creates and lists AMAPs; refuses a blank name (422)', async () => {
    expect((await post('/api/amaps', { name: '  ' })).status).toBe(422);
    const res = await request(app).get('/api/amaps');
    expect(res.body).toEqual([{ id: amapId, name: 'AMAP Porto' }]);
  });
});
