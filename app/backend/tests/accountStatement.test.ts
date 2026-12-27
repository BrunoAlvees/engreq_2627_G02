import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  AccountStatementService,
  calculateStatements,
  lineValue,
  type Subscription,
  type SubscriptionLine,
} from '../src/domain/accountStatement.js';
import { CalendarDate, DateRange } from '../src/domain/calendarDate.js';
import type { SubscriptionPeriodStatus } from '../src/domain/subscriptionPeriod.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from '../src/repositories/inMemorySubscriptionSource.js';
import { openAccess } from './openAccess.js';

// US5: "As an AMAP Manager I want to trigger the calculation of the amounts to be paid by the Co-producers and of
// the amounts to be received by the Producers (...) balances carried over from previous periods".
// Each test is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us5-amounts-and-balances.md
// Who may calculate (only a manager of the period's AMAP) is tested in tests/access.test.ts (T6).

const eur = (cents: number) => ({ cents, currency: 'EUR' as const });
const line = (subscribedQuantity: number, cents: number, deliveredQuantity: number | null = null): SubscriptionLine => ({
  deliveryDateId: 'd1',
  subscribedQuantity,
  deliveredQuantity,
  referencePrice: eur(cents),
});
const marta = { id: 'cp-marta', name: 'Marta Silva' };
const rui = { id: 'cp-rui', name: 'Rui Martins' };
const quinta = { id: 'p-quinta', name: 'Quinta da Serrinha' };
const biogoods = { id: 'p-bio', name: 'BioGoods' };

let app: ReturnType<typeof createApp>;
let periodRepo: InMemorySubscriptionPeriodRepository;
let source: InMemorySubscriptionSource;
let n = 0;

function subscribe(periodId: string, coProducer: typeof marta, producer: typeof quinta, lines: SubscriptionLine[], paid: number[] = []) {
  const s: Subscription = { id: `s${++n}`, periodId, coProducer, producer, lines, payments: paid.map((c) => ({ amount: eur(c) })) };
  source.add(s);
  return s;
}

async function period(id: string, start: string, end: string, status: SubscriptionPeriodStatus = 'OPEN') {
  const dates = DateRange.of(CalendarDate.parse(start, 'start'), CalendarDate.parse(end, 'end'));
  await periodRepo.addPeriod({ id, amapId: 'amap-porto', dates, status, deliveryDates: [] });
  return id;
}

const calculate = (periodId: string) => request(app).post(`/api/subscription-periods/${periodId}/account-statements`).send();
const statements = (periodId: string) => request(app).get(`/api/subscription-periods/${periodId}/account-statements`);
const byName = (list: { holder: { name: string } }[], name: string) => list.find((s) => s.holder.name === name);

beforeEach(async () => {
  periodRepo = new InMemorySubscriptionPeriodRepository();
  source = new InMemorySubscriptionSource();
  await periodRepo.addAmap({ id: 'amap-porto', name: 'AMAP Porto' });
  const accounts = new AccountStatementService(periodRepo, source, new InMemoryAccountStatementRepository());
  app = createApp({ accounts, authenticator: openAccess });
});

describe('AC1 trigger: the manager calculates an open period and gets one statement per co-producer and producer', () => {
  it('answers 201 with Location and the statements of both sides', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, rui, quinta, [line(1, 1500)]); // Rui first: the answer is sorted by name
    subscribe(p, marta, quinta, [line(2, 1000)]);
    const res = await calculate(p);
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/subscription-periods/${p}/account-statements`);
    expect(res.body.calculatedAt).toEqual(expect.any(String));
    expect(res.body.coProducers.map((s: { holder: { name: string } }) => s.holder.name)).toEqual(['Marta Silva', 'Rui Martins']);
    expect(res.body.producers.map((s: { holder: { name: string } }) => s.holder.name)).toEqual(['Quinta da Serrinha']);
  });

  it('a period with no subscriptions gives empty lists (201)', async () => {
    const res = await calculate(await period('p1', '2027-01-01', '2027-06-30'));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ coProducers: [], producers: [] });
  });
});

describe('AC2 amount: the period amount is the subscribed quantity × reference price, in cents', () => {
  it('adds the lines of all subscriptions of a co-producer, across producers', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(2, 1250), line(3, 400)]); // 25,00 + 12,00
    subscribe(p, marta, biogoods, [line(1, 2600)]); // 26,00
    const res = await calculate(p);
    expect(byName(res.body.coProducers, 'Marta Silva')).toMatchObject({ periodAmount: eur(6300), payments: eur(0), balance: eur(6300) });
  });

  it('rounds each line to the cent and refuses a quantity of 0 or less (422)', () => {
    expect(lineValue(line(1.5, 333))).toEqual(eur(500)); // 499,5 → 500
    expect(() => lineValue(line(0, 100))).toThrow(expect.objectContaining({ status: 422, code: 'INVALID_SUBSCRIPTION' }));
  });

  it('refuses a reference price of 0, negative, with a fraction of a cent or not in euros (422)', () => {
    const bad = [line(1, 0), line(1, -100), line(1, 12.5), { ...line(1, 100), referencePrice: { cents: 100, currency: 'USD' as 'EUR' } }];
    for (const l of bad) {
      expect(() => lineValue(l)).toThrow(expect.objectContaining({ status: 422, code: 'INVALID_SUBSCRIPTION' }));
    }
  });
});

describe('AC3 payments: the payments made are deducted from what is due', () => {
  it('balance = previous balance + period amount − payments', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(4, 1000)], [1500, 1000]);
    const res = await calculate(p);
    expect(byName(res.body.coProducers, 'Marta Silva')).toMatchObject({
      previousBalance: eur(0), periodAmount: eur(4000), payments: eur(2500), balance: eur(1500),
    });
  });

  it('paying more than due leaves a negative balance (a credit)', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)], [1200]);
    expect(byName((await calculate(p)).body.coProducers, 'Marta Silva').balance).toEqual(eur(-200));
  });

  it('refuses a payment of 0 or less (422)', () => {
    const s = { id: 's', periodId: 'p', coProducer: marta, producer: quinta, lines: [line(1, 100)], payments: [{ amount: eur(0) }] };
    expect(() => calculateStatements('p', [s], [])).toThrow(expect.objectContaining({ status: 422, code: 'INVALID_PAYMENT' }));
  });
});

describe('AC4 carry-over: the balance of the previous period is carried to the next one', () => {
  it('uses the final balance of the previous open period as the previous balance', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p1, marta, quinta, [line(3, 1000)], [2000]); // owes 10,00
    subscribe(p2, marta, quinta, [line(2, 1000)], [500]);
    await calculate(p1);
    const res = await calculate(p2);
    expect(byName(res.body.coProducers, 'Marta Silva')).toMatchObject({
      previousBalance: eur(1000), periodAmount: eur(2000), payments: eur(500), balance: eur(2500),
    });
    expect(byName(res.body.producers, 'Quinta da Serrinha')).toMatchObject({ previousBalance: eur(1000), balance: eur(2500) });
  });

  it('a holder with a balance but no subscription in the new period still gets a statement', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p1, rui, quinta, [line(1, 1000)], [1300]); // credit of 3,00
    await calculate(p1);
    const res = await calculate(p2);
    expect(byName(res.body.coProducers, 'Rui Martins')).toMatchObject({
      previousBalance: eur(-300), periodAmount: eur(0), payments: eur(0), balance: eur(-300),
    });
    expect(byName(res.body.producers, 'Quinta da Serrinha')).toMatchObject({ previousBalance: eur(-300), balance: eur(-300) });
  });

  it('a holder renamed between periods shows the current name', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p1, marta, quinta, [line(1, 1000)]);
    await calculate(p1);
    subscribe(p2, { id: marta.id, name: 'Marta Silva Costa' }, quinta, [line(1, 1000)]);
    const res = await calculate(p2);
    expect(res.body.coProducers).toHaveLength(1);
    expect(res.body.coProducers[0].holder.name).toBe('Marta Silva Costa');
  });

  it('a settled holder (balance 0) with no new subscription does not get a statement', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p1, rui, quinta, [line(1, 1000)], [1000]);
    await calculate(p1);
    expect((await calculate(p2)).body.coProducers).toEqual([]);
  });

  it('draft periods are skipped: the balance comes from the last open period before', async () => {
    const p1 = await period('p1', '2026-01-01', '2026-06-30');
    await period('draft', '2026-07-01', '2026-12-31', 'DRAFT');
    const p3 = await period('p3', '2027-01-01', '2027-06-30');
    subscribe(p1, marta, quinta, [line(1, 700)]);
    await calculate(p1);
    expect(byName((await calculate(p3)).body.coProducers, 'Marta Silva').previousBalance).toEqual(eur(700));
  });
});

describe('AC5 risk sharing: delivered quantities do not change the amounts (Q3)', () => {
  it('a line delivered with less or more than subscribed keeps the subscribed value', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(2, 1000, 1), line(1, 500, 3)]);
    const res = await calculate(p);
    expect(byName(res.body.coProducers, 'Marta Silva').periodAmount).toEqual(eur(2500));
  });
});

describe('AC6 producers: each producer gets what it is owed from its subscriptions and the payments received', () => {
  it('adds the subscriptions of all co-producers to that producer, and only those', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(2, 1000)], [2000]);
    subscribe(p, rui, quinta, [line(1, 1500)]);
    subscribe(p, marta, biogoods, [line(1, 2600)], [1000]);
    const res = await calculate(p);
    expect(byName(res.body.producers, 'Quinta da Serrinha')).toMatchObject({
      holder: { kind: 'PRODUCER', id: quinta.id, name: quinta.name }, periodAmount: eur(3500), payments: eur(2000), balance: eur(1500),
    });
    expect(byName(res.body.producers, 'BioGoods')).toMatchObject({ periodAmount: eur(2600), payments: eur(1000), balance: eur(1600) });
  });
});

describe('AC7 consult: the manager reads the statements of a period', () => {
  it('200 with the last calculation', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)]);
    const created = (await calculate(p)).body;
    const res = await statements(p);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(created);
  });

  it('200 with calculatedAt null and empty lists before the first calculation', async () => {
    const res = await statements(await period('p1', '2027-01-01', '2027-06-30'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      periodId: 'p1', calculatedAt: null, coProducers: [], producers: [],
      amap: null, paymentCounts: { withAggregation: 0, withoutAggregation: 0 }, // Sprint 2 (account aggregation)
    });
  });

  it('404 for a period that does not exist (read and calculate)', async () => {
    for (const res of [await statements('nope'), await calculate('nope')]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });
});

describe('AC8 conflicts: 409 when the period cannot be calculated', () => {
  it('a draft period (no subscriptions yet)', async () => {
    const res = await calculate(await period('p1', '2027-01-01', '2027-06-30', 'DRAFT'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_NOT_OPEN');
  });

  it('the previous open period was not calculated (its balances are unknown)', async () => {
    await period('p1', '2026-07-01', '2026-12-31');
    const res = await calculate(await period('p2', '2027-01-01', '2027-06-30'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PREVIOUS_PERIOD_NOT_CALCULATED');
  });
});

describe('AC9 recalculation: calculating again replaces the statements and carries the new balances forward', () => {
  it('a new payment lowers the balance on the second calculation (200), with no duplicates', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    const s = subscribe(p, marta, quinta, [line(2, 1000)]);
    await calculate(p);
    s.payments.push({ amount: eur(1500) });
    const res = await calculate(p);
    expect(res.status).toBe(200);
    expect(res.body.coProducers).toHaveLength(1);
    expect(byName(res.body.coProducers, 'Marta Silva').balance).toEqual(eur(500));
    expect((await statements(p)).body.coProducers[0].balance).toEqual(eur(500));
  });

  it('recalculating a period also recalculates the later periods already calculated', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    const s = subscribe(p1, marta, quinta, [line(2, 1000)]);
    await calculate(p1);
    await calculate(p2);
    s.payments.push({ amount: eur(2000) }); // Marta pays what she owed in p1
    expect((await calculate(p1)).status).toBe(200);
    expect((await statements(p2)).body.coProducers).toEqual([]); // nothing left to carry
  });

  it('a period opened between two calculated periods can be calculated, and the later one follows', async () => {
    const p1 = await period('p1', '2026-01-01', '2026-06-30');
    await period('p2', '2026-07-01', '2026-12-31', 'DRAFT');
    const p3 = await period('p3', '2027-01-01', '2027-06-30');
    subscribe(p1, marta, quinta, [line(1, 1000)]);
    await calculate(p1);
    await calculate(p3);
    await periodRepo.openPeriod('p2');
    subscribe('p2', marta, quinta, [line(1, 500)]);
    expect((await calculate('p2')).status).toBe(201);
    expect(byName((await statements(p3)).body.coProducers, 'Marta Silva')).toMatchObject({ previousBalance: eur(1500), balance: eur(1500) });
  });
});
