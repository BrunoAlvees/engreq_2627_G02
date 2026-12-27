import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  AccountStatementService,
  calculateStatements,
  paymentCounts,
  type Subscription,
  type SubscriptionLine,
} from '../src/domain/accountStatement.js';
import { CalendarDate, DateRange } from '../src/domain/calendarDate.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemoryAMAPPaymentRepository } from '../src/repositories/inMemoryAMAPPaymentRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from '../src/repositories/inMemorySubscriptionSource.js';
import { openAccess } from './openAccess.js';

// US5 Sprint 2 (brief v2): account aggregation, with the AMAP as intermediary. Each test is named after the
// acceptance criterion (AC10 to AC15) it covers: see _bmad-output/implementation-artifacts/us5-account-aggregation.md
// Who may record and read the payments through the AMAP is tested in tests/access.test.ts (T6).

const eur = (cents: number) => ({ cents, currency: 'EUR' as const });
const line = (subscribedQuantity: number, cents: number): SubscriptionLine => ({
  deliveryDateId: 'd1',
  subscribedQuantity,
  deliveredQuantity: null,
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

async function period(id: string, start: string, end: string) {
  const dates = DateRange.of(CalendarDate.parse(start, 'start'), CalendarDate.parse(end, 'end'));
  await periodRepo.addPeriod({ id, amapId: 'amap-porto', dates, status: 'OPEN', deliveryDates: [] });
  return id;
}

const calculate = (periodId: string) => request(app).post(`/api/subscription-periods/${periodId}/account-statements`).send();
const pay = (periodId: string, body: object) => request(app).post(`/api/subscription-periods/${periodId}/amap-payments`).send(body);
const toAmap = (who: { id: string }, cents: number) => ({ holder: { kind: 'CO_PRODUCER', id: who.id }, amount: { cents }, method: 'BANK_TRANSFER', paidOn: '2026-12-20' });
const fromAmap = (who: { id: string }, cents: number) => ({ holder: { kind: 'PRODUCER', id: who.id }, amount: { cents }, method: 'BANK_TRANSFER', paidOn: '2026-12-21' });
const byName = (list: { holder: { name: string } }[], name: string) => list.find((s) => s.holder.name === name);

beforeEach(async () => {
  periodRepo = new InMemorySubscriptionPeriodRepository();
  source = new InMemorySubscriptionSource();
  await periodRepo.addAmap({ id: 'amap-porto', name: 'AMAP Porto' });
  const today = () => CalendarDate.parse('2026-12-27', 'today');
  const accounts = new AccountStatementService(periodRepo, source, new InMemoryAccountStatementRepository(), new InMemoryAMAPPaymentRepository(), today);
  app = createApp({ accounts, authenticator: openAccess });
});

describe('AC10 one amount per co-producer to pay the AMAP, all producers added, previous balance included', () => {
  it('a co-producer of two producers has one balance; one payment to the AMAP settles it', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    subscribe(p1, marta, quinta, [line(1, 500)], []); // leaves 5,00 € to carry
    await calculate(p1);
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p2, marta, quinta, [line(2, 1000)]); // 20,00
    subscribe(p2, marta, biogoods, [line(1, 1500)]); // 15,00
    const first = await calculate(p2);
    expect(first.body.coProducers).toHaveLength(1);
    expect(byName(first.body.coProducers, 'Marta Silva')).toMatchObject({ previousBalance: eur(500), periodAmount: eur(3500), balance: eur(4000) });

    expect((await pay(p2, toAmap(marta, 4000))).status).toBe(201);
    const res = await calculate(p2);
    expect(byName(res.body.coProducers, 'Marta Silva')).toMatchObject({ payments: eur(4000), balance: eur(0) });
  });
});

describe('AC11 one amount per producer that the AMAP pays, all co-producers added, previous balance included', () => {
  it("a producer's balance adds every co-producer and falls when the AMAP pays it", async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    subscribe(p1, rui, quinta, [line(1, 300)]); // the farm is still owed 3,00
    await calculate(p1);
    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    subscribe(p2, marta, quinta, [line(2, 1000)]);
    subscribe(p2, rui, quinta, [line(1, 1200)]);
    await calculate(p2);
    await pay(p2, fromAmap(quinta, 2000));
    const res = await calculate(p2);
    expect(res.body.producers).toHaveLength(1);
    expect(byName(res.body.producers, 'Quinta da Serrinha')).toMatchObject({
      previousBalance: eur(300), periodAmount: eur(3200), payments: eur(2000), balance: eur(1500),
    });
  });
});

describe('AC12 the manager records payments to and from the AMAP; they count in the next calculation', () => {
  it('201 with the payment; listed; not counted until the period is calculated again', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 2000)]);
    await calculate(p);
    const res = await pay(p, toAmap(marta, 2000));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      periodId: p, holder: { kind: 'CO_PRODUCER', id: marta.id, name: 'Marta Silva' }, amount: eur(2000), method: 'BANK_TRANSFER',
      paidAt: '2026-12-20T00:00:00.000Z',
    });
    await pay(p, fromAmap(quinta, 1500));
    const list = await request(app).get(`/api/subscription-periods/${p}/amap-payments`);
    expect(list.status).toBe(200);
    expect(list.body.map((x: { holder: { kind: string } }) => x.holder.kind)).toEqual(['CO_PRODUCER', 'PRODUCER']);

    const stale = await request(app).get(`/api/subscription-periods/${p}/account-statements`);
    expect(byName(stale.body.coProducers, 'Marta Silva')).toMatchObject({ balance: eur(2000) }); // not recalculated yet
    const fresh = await calculate(p);
    expect(byName(fresh.body.coProducers, 'Marta Silva')).toMatchObject({ balance: eur(0) });
    expect(byName(fresh.body.producers, 'Quinta da Serrinha')).toMatchObject({ balance: eur(500) });
  });

  it('without paidOn the payment is dated today (in Portugal)', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)]);
    await calculate(p);
    const res = await pay(p, { holder: { kind: 'CO_PRODUCER', id: marta.id }, amount: { cents: 1000 }, method: 'CASH' });
    expect(res.status).toBe(201);
    expect(res.body.paidAt).toBe('2026-12-27T00:00:00.000Z');
  });

  it('paying more than due leaves a credit (the amount is not capped by the balance)', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)]);
    await calculate(p);
    await pay(p, toAmap(marta, 1200));
    expect(byName((await calculate(p)).body.coProducers, 'Marta Silva')).toMatchObject({ balance: eur(-200) });
  });

  it('409 before the period is calculated; 404 unknown period', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)]);
    const res = await pay(p, toAmap(marta, 1000));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_NOT_CALCULATED');
    expect((await pay('nope', toAmap(marta, 1000))).status).toBe(404);
    expect((await request(app).get('/api/subscription-periods/nope/amap-payments')).status).toBe(404);
  });

  it('422 for a holder not in the period, a bad holder, amount, method or a date in the future', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)]);
    await calculate(p);
    const code = async (body: object) => (await pay(p, body)).body.error?.code;
    expect(await code(toAmap(rui, 1000))).toBe('HOLDER_NOT_IN_PERIOD');
    expect(await code(toAmap(quinta, 1000))).toBe('HOLDER_NOT_IN_PERIOD'); // a producer does not pay the AMAP
    expect(await code({ ...toAmap(marta, 1000), holder: { kind: 'AMAP', id: 'amap-porto' } })).toBe('INVALID_HOLDER');
    expect(await code({ ...toAmap(marta, 1000), holder: undefined })).toBe('INVALID_HOLDER');
    expect(await code(toAmap(marta, 0))).toBe('INVALID_AMOUNT');
    expect(await code(toAmap(marta, 10.5))).toBe('INVALID_AMOUNT');
    expect(await code(toAmap(marta, 100_000_001))).toBe('INVALID_AMOUNT'); // above 1 000 000,00 €
    expect(await code({ ...toAmap(marta, 1000), amount: { cents: 1000, currency: 'USD' } })).toBe('INVALID_AMOUNT');
    expect(await code({ ...toAmap(marta, 1000), method: 'STRIPE' })).toBe('INVALID_METHOD');
    expect(await code({ ...toAmap(marta, 1000), paidOn: '2026-12-28' })).toBe('DATE_IN_FUTURE');
    expect(await code({ ...toAmap(marta, 1000), paidOn: '28/12/2026' })).toBe('INVALID_DATE');
    expect((await request(app).get(`/api/subscription-periods/${p}/amap-payments`)).body).toEqual([]);
  });
});

describe("AC13 the AMAP's account: collected, paid to producers and the difference, carried to the next period", () => {
  it('collected − paid is the money the AMAP holds, and it is its previous balance in the next period', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    subscribe(p1, marta, quinta, [line(1, 2000)]);
    subscribe(p1, marta, biogoods, [line(1, 1000)]);
    await calculate(p1);
    await pay(p1, toAmap(marta, 3000));
    await pay(p1, fromAmap(quinta, 2000));
    const res = await calculate(p1);
    expect(res.body.amap).toMatchObject({
      holder: { kind: 'AMAP', id: 'amap-porto', name: 'AMAP Porto' },
      previousBalance: eur(0), periodAmount: eur(3000), payments: eur(2000), balance: eur(1000),
    });
    expect(byName(res.body.producers, 'BioGoods')).toMatchObject({ balance: eur(1000) }); // what the AMAP still owes

    const p2 = await period('p2', '2027-01-01', '2027-06-30');
    await calculate(p2);
    await pay(p2, fromAmap(biogoods, 1000)); // BioGoods carried over with 10,00, so it has a statement in p2
    const next = await calculate(p2);
    expect(next.body.amap).toMatchObject({ previousBalance: eur(1000), periodAmount: eur(0), payments: eur(1000), balance: eur(0) });
    expect(byName(next.body.producers, 'BioGoods')).toMatchObject({ previousBalance: eur(1000), balance: eur(0) });
  });

  it('without payments through the AMAP its account is all zeros', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 1000)], [1000]);
    expect((await calculate(p)).body.amap).toMatchObject({ previousBalance: eur(0), periodAmount: eur(0), payments: eur(0), balance: eur(0) });
  });
});

describe('AC14 how many payments the period needs with aggregation and without it', () => {
  it('3 co-producers × 2 producers: 6 payments without, 5 with (3 to the AMAP, 2 from it)', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    const ana = { id: 'cp-ana', name: 'Ana' };
    for (const cp of [marta, rui, ana]) {
      subscribe(p, cp, quinta, [line(1, 1000)]);
      subscribe(p, cp, biogoods, [line(1, 500)]);
    }
    const res = await calculate(p);
    expect(res.body.paymentCounts).toEqual({ withAggregation: 5, withoutAggregation: 6 });
    expect((await request(app).get(`/api/subscription-periods/${p}/account-statements`)).body.paymentCounts).toEqual({ withAggregation: 5, withoutAggregation: 6 });
  });

  it('counts a co-producer and producer once even with two subscriptions between them', () => {
    const s = (cp: typeof marta, pr: typeof quinta): Subscription => ({ id: `x${++n}`, periodId: 'p', coProducer: cp, producer: pr, lines: [line(1, 100)], payments: [] });
    expect(paymentCounts([s(marta, quinta), s(marta, quinta), s(rui, quinta)])).toEqual({ withAggregation: 3, withoutAggregation: 2 });
    expect(paymentCounts([])).toEqual({ withAggregation: 0, withoutAggregation: 0 });
  });

  it('holders with only a balance carried over still need payments: one each with aggregation, at least one without', async () => {
    const p1 = await period('p1', '2026-07-01', '2026-12-31');
    subscribe(p1, marta, quinta, [line(1, 1000)]);
    await calculate(p1);
    const p2 = await period('p2', '2027-01-01', '2027-06-30'); // no subscriptions: Marta and the farm carry 10,00
    expect((await calculate(p2)).body.paymentCounts).toEqual({ withAggregation: 2, withoutAggregation: 1 });
  });
});

describe('AC15 payments recorded on a subscription (Sprint 1, US4) still count; no balance changes with aggregation', () => {
  it('the same statements with and without aggregation when nothing is paid through the AMAP', () => {
    const subs: Subscription[] = [
      { id: 'a', periodId: 'p', coProducer: marta, producer: quinta, lines: [line(2, 1000)], payments: [{ amount: eur(1500) }] },
      { id: 'b', periodId: 'p', coProducer: marta, producer: biogoods, lines: [line(1, 800)], payments: [] },
    ];
    const without = calculateStatements('p', subs, []);
    const withIt = calculateStatements('p', subs, [], { amap: { id: 'amap-porto', name: 'AMAP Porto' }, payments: [] });
    expect(withIt.filter((s) => s.holder.kind !== 'AMAP')).toEqual(without);
  });

  it('a payment to the farm and a payment to the AMAP add up in the co-producer statement', async () => {
    const p = await period('p1', '2027-01-01', '2027-06-30');
    subscribe(p, marta, quinta, [line(1, 2000)], [500]); // 5,00 paid to the farm in Sprint 1 (US4)
    await calculate(p);
    await pay(p, toAmap(marta, 1500));
    const res = await calculate(p);
    expect(byName(res.body.coProducers, 'Marta Silva')).toMatchObject({ payments: eur(2000), balance: eur(0) });
    // the farm got 5,00 directly; the AMAP still has to pass on the 15,00 it collected
    expect(byName(res.body.producers, 'Quinta da Serrinha')).toMatchObject({ payments: eur(500), balance: eur(1500) });
    expect(res.body.amap).toMatchObject({ periodAmount: eur(1500), balance: eur(1500) });
  });
});
