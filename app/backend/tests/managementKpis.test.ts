import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Subscription, SubscriptionLine } from '../src/domain/accountStatement.js';
import { CalendarDate, DateRange } from '../src/domain/calendarDate.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import type { SubscriptionPeriodStatus } from '../src/domain/subscriptionPeriod.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from '../src/repositories/inMemorySubscriptionSource.js';
import { openAccess } from './openAccess.js';

// US7: "As a Manager I want to consult some KPIs critical for management, e.g. value delivered per producer per
// delivery and per period, average value subscribed per co-producer per delivery and per period".
// K1 and K2 with the formulas of docs/tp2/Sprint1PlanEN.md, 2.1. Each describe is named after its acceptance
// criterion (_bmad-output/implementation-artifacts/us7-management-kpis.md). AC3 (who may read) is in access.test.ts.
// The data is the Sprint Review demo (plan, 2.2): BioGoods basket and eggs, Serrinha olive oil, Luisa and a second
// co-producer, eggs not delivered to Luisa on 12/01.

const eur = (cents: number) => ({ cents, currency: 'EUR' as const });
const line = (deliveryDateId: string, subscribedQuantity: number, cents: number, deliveredQuantity: number | null = null): SubscriptionLine => ({
  deliveryDateId,
  subscribedQuantity,
  deliveredQuantity,
  referencePrice: eur(cents),
});
const luisa = { id: 'cp-luisa', name: 'Luisa Marques' };
const ana = { id: 'cp-ana', name: 'Ana Costa' };
const bio = { id: 'p-bio', name: 'BioGoods' };
const serrinha = { id: 'p-serrinha', name: 'Quinta da Serrinha' };
const BASKET = 1650; // farm basket, 16.50 €
const EGGS = 350; // eggs, dozen, 3.50 €
const OIL = 1200; // olive oil 0.75 L, 12.00 €

let app: ReturnType<typeof createApp>;
let periodRepo: InMemorySubscriptionPeriodRepository;
let source: InMemorySubscriptionSource;
let n = 0;

function subscribe(coProducer: typeof luisa, producer: typeof bio, lines: SubscriptionLine[], periodId = 'p1') {
  const s: Subscription = { id: `s${++n}`, periodId, coProducer, producer, lines, payments: [] };
  source.add(s);
}
const kpis = (periodId = 'p1') => request(app).get(`/api/subscription-periods/${periodId}/kpis`);

async function period(id: string, status: SubscriptionPeriodStatus = 'OPEN') {
  const dates = DateRange.of(CalendarDate.parse('2027-01-01', 'start'), CalendarDate.parse('2027-06-30', 'end'));
  await periodRepo.addPeriod({ id, amapId: 'amap-porto', dates, status, deliveryDates: [] });
  for (const [i, d] of ['2027-01-12', '2027-01-26', '2027-02-09'].entries()) {
    await periodRepo.addDeliveryDate({ id: `d${i + 1}`, periodId: id, date: CalendarDate.parse(d, 'date') });
  }
}

beforeEach(async () => {
  periodRepo = new InMemorySubscriptionPeriodRepository();
  source = new InMemorySubscriptionSource();
  await periodRepo.addAmap({ id: 'amap-porto', name: 'AMAP Porto' });
  app = createApp({ kpis: new ManagementKpiService(periodRepo, source), authenticator: openAccess });
  await period('p1');
  // Luisa: a basket on each date and eggs on 12/01 (not delivered: 0 instead of 1) from BioGoods; olive oil on 26/01.
  subscribe(luisa, bio, [line('d1', 1, BASKET, 1), line('d2', 1, BASKET, 1), line('d3', 1, BASKET), line('d1', 1, EGGS, 0)]);
  subscribe(luisa, serrinha, [line('d2', 1, OIL, 1)]);
  // Ana: a basket on 12/01 and 26/01; 12/01 delivered, 26/01 with two baskets delivered instead of one.
  subscribe(ana, bio, [line('d1', 1, BASKET, 1), line('d2', 1, BASKET, 2)]);
});

describe('AC1 K1: value delivered per producer, per delivery and per period (delivered quantity × reference price)', () => {
  it('sums the delivered value of each producer on each delivery date and over the period, by producer name', async () => {
    const res = await kpis();
    expect(res.status).toBe(200);
    expect(res.body.deliveryDates.map((d: { date: string }) => d.date)).toEqual(['2027-01-12', '2027-01-26', '2027-02-09']);
    const [bioK1, serrinhaK1] = res.body.deliveredByProducer;
    expect(bioK1.producer.name).toBe('BioGoods');
    // 12/01: 2 baskets, eggs 0; 26/01: Luisa 1 + Ana 2 baskets; 09/02: not delivered yet
    expect(bioK1.byDelivery.map((d: { delivered: { cents: number } }) => d.delivered.cents)).toEqual([2 * BASKET, 3 * BASKET, 0]);
    expect(bioK1.period).toEqual(eur(5 * BASKET));
    expect(serrinhaK1.producer.name).toBe('Quinta da Serrinha');
    expect(serrinhaK1.byDelivery.map((d: { delivered: { cents: number } }) => d.delivered.cents)).toEqual([0, OIL, 0]);
    expect(serrinhaK1.period).toEqual(eur(OIL));
  });

  it('says which deliveries are not recorded yet (US6), so 0 € is not read as nothing delivered', async () => {
    const [bioK1, serrinhaK1] = (await kpis()).body.deliveredByProducer;
    expect(bioK1.byDelivery.map((d: { recorded: boolean }) => d.recorded)).toEqual([true, true, false]);
    expect(serrinhaK1.byDelivery.map((d: { recorded: boolean }) => d.recorded)).toEqual([false, true, false]);
  });
});

describe('AC2 K2: average value subscribed per co-producer, per delivery and per period', () => {
  it('divides the subscribed value by the co-producers with a line on that date, and over the period', async () => {
    const res = await kpis();
    const [d1, d2, d3] = res.body.averageByDelivery;
    // 12/01: Luisa basket + eggs, Ana basket → 2 co-producers
    expect(d1).toMatchObject({ subscribed: eur(2 * BASKET + EGGS), coProducers: 2, average: eur(Math.round((2 * BASKET + EGGS) / 2)) });
    // 26/01: Luisa basket + oil, Ana basket
    expect(d2).toMatchObject({ subscribed: eur(2 * BASKET + OIL), coProducers: 2, average: eur((2 * BASKET + OIL) / 2) });
    // 09/02: Luisa only
    expect(d3).toMatchObject({ subscribed: eur(BASKET), coProducers: 1, average: eur(BASKET) });
    // the subscribed value is used, not the delivered one (Ana's second basket on 26/01 does not count)
    const total = 5 * BASKET + EGGS + OIL;
    expect(res.body.averageOverPeriod).toEqual({ subscribed: eur(total), coProducers: 2, average: eur(Math.round(total / 2)) });
  });

  it('has no average (null) on a date nobody subscribed, and all zeros in a period without subscriptions', async () => {
    await period('p2', 'DRAFT');
    const res = await kpis('p2');
    expect(res.status).toBe(200);
    expect(res.body.deliveredByProducer).toEqual([]);
    expect(res.body.averageByDelivery.map((a: { average: unknown }) => a.average)).toEqual([null, null, null]);
    expect(res.body.averageOverPeriod).toEqual({ subscribed: eur(0), coProducers: 0, average: null });
  });
});

describe('AC4 unknown period', () => {
  it('answers 404', async () => {
    const res = await kpis('nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('AC5 invalid subscription data from US4/US6 is refused, not counted', () => {
  it.each([
    ['a negative delivered quantity', line('d1', 1, BASKET, -1)],
    ['a line on a date of another period', line('elsewhere', 1, BASKET)],
    ['a subscribed quantity of 0', line('d1', 0, BASKET)],
  ])('answers 422 for %s', async (_what, bad) => {
    subscribe(ana, serrinha, [bad]);
    const res = await kpis();
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_SUBSCRIPTION');
  });
});
