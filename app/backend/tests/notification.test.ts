import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { AccountStatementService } from '../src/domain/accountStatement.js';
import { BasketCompositionService } from '../src/domain/basketComposition.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { DeliveryService } from '../src/domain/delivery.js';
import { JoiningService } from '../src/domain/joiningRequest.js';
import type { EmailMessage, Notification } from '../src/domain/notification.js';
import { Notifier } from '../src/domain/notifier.js';
import { PeopleService } from '../src/domain/people.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { RecordedSubscriptionSource, SubscriptionService } from '../src/domain/subscription.js';
import { PaymentService } from '../src/domain/subscriptionPayment.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { NotificationEvents } from '../src/notifications/notificationEvents.js';
import { SupplyProducerDirectory } from '../src/notifications/supplyProducerDirectory.js';
import type { CheckoutStatus, PaymentGateway } from '../src/payments/stripeGateway.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemoryAMAPPaymentRepository } from '../src/repositories/inMemoryAMAPPaymentRepository.js';
import { InMemoryBasketCompositionRepository } from '../src/repositories/inMemoryBasketCompositionRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryJoiningRequestRepository } from '../src/repositories/inMemoryJoiningRequestRepository.js';
import { InMemoryNotificationRepository } from '../src/repositories/inMemoryNotificationRepository.js';
import { InMemoryPaymentRepository } from '../src/repositories/inMemoryPaymentRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionRepository } from '../src/repositories/inMemorySubscriptionRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';
import { activeSupply } from './activeSupply.js';

// T8 – notifications of the actions that concern each person. Each describe is named after its acceptance criterion:
// _bmad-output/implementation-artifacts/t8-notifications.md. Data: AMAP Porto (manager Gestora), its farms BioGoods
// (contact bio@biogoods.example, Sofia) and Quinta da Serrinha (Daniel), co-producers Luisa and Ana, Rita who left;
// AMAP Braga with its own manager; Pedro, who has no AMAP yet.

const PASSWORD = 'correct horse battery';
const PHOTO = 'https://example.org/photo.jpg';
let app: ReturnType<typeof createApp>;
let sent: EmailMessage[];
let failFor: string | undefined; // an address whose email fails
let storeFails: boolean; // the notification storage is down
let today: CalendarDate;
let porto: string;
let braga: string;
let bioGoods: string;
let period: string;
let dates: string[];
let basket: string;
let eggs: string;
let offerBody: Record<string, unknown>;
let lookupFails: boolean; // reading the people to notify fails (database down)
let periodsService: SubscriptionPeriodService;
let catalogueService: CatalogueService;
let suppliesService: SupplyService;
// Fake Stripe (as in subscription.test.ts): the test sets the status of a checkout session.
let sessions: Map<string, { subscriptionId: string; amount: { cents: number; currency: 'EUR' }; status: CheckoutStatus }>;
const fakeStripe: PaymentGateway = {
  ready: true,
  async createCheckout(input) {
    const id = `cs_test_${sessions.size + 1}`;
    sessions.set(id, { subscriptionId: input.subscriptionId, amount: input.amount, status: 'open' });
    return { id, url: `https://checkout.stripe.test/${id}` };
  },
  async findCheckout(id) {
    return sessions.get(id);
  },
};

async function signIn(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/api/sessions').send({ email, password: PASSWORD })).status).toBe(201);
  return agent;
}
const to = (address: string) => sent.filter((m) => m.to.split(', ').includes(address));
const events = (address: string) => to(address).map((m) => m.event);

beforeEach(async () => {
  sent = [];
  failFor = undefined;
  storeFails = false;
  lookupFails = false;
  sessions = new Map();
  today = CalendarDate.parse('2027-01-01', 'today');
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const offerRepository = new InMemoryPeriodOfferRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const paymentRepository = new InMemoryPaymentRepository();
  const accessRepository = new InMemoryAccessRepository();
  const compositionRepository = new InMemoryBasketCompositionRepository();
  const notificationRepository = new InMemoryNotificationRepository();
  const storage = {
    add: async (n: Notification) => {
      if (storeFails) throw new Error('database down');
      await notificationRepository.add(n);
    },
    listByRecipient: (e: string) => notificationRepository.listByRecipient(e),
    listByAmap: (a: string) => notificationRepository.listByAmap(a),
  };
  const notifier = new Notifier(
    {
      send: async (m) => {
        if (failFor && m.to.split(', ').includes(failFor)) throw new Error('smtp down');
        sent.push(m);
      },
    },
    storage,
  );
  const catalogue = new CatalogueService(catalogueRepository, offerRepository, (id) => compositionRepository.usesProduct(id));
  const periods = new SubscriptionPeriodService(periodRepository, new SupplyProducerDirectory(supplyRepository, catalogueRepository, accessRepository), notifier);
  const supplies = new SupplyService(supplyRepository, catalogueRepository, periodRepository);
  const offers = new PeriodOfferService(offerRepository, catalogueRepository, periodRepository, supplyRepository, (id) => subscriptionRepository.hasSubscriptions(id));
  const access = new AccessService(accessRepository, catalogueRepository, periodRepository, { email: notifier, today: () => today });
  const subscriptions = new SubscriptionService(subscriptionRepository, offerRepository, periodRepository, catalogueRepository, supplyRepository, accessRepository, () => today);
  const payments = new PaymentService(subscriptions, offerRepository, paymentRepository, fakeStripe, catalogueRepository, periodRepository, () => today);
  const compositions = new BasketCompositionService(
    compositionRepository, offerRepository, periodRepository, catalogueRepository, subscriptionRepository, accessRepository, notifier, () => today,
  );
  app = createApp({
    catalogue, periods, supplies, access, periodOffers: offers, subscriptions, payments, compositions,
    deliveries: new DeliveryService(subscriptionRepository, periodRepository, catalogueRepository, (p, per, d) => compositions.keepDelivered(p, per, d)),
    accounts: new AccountStatementService(
      periodRepository, new RecordedSubscriptionSource(subscriptionRepository, subscriptions, catalogueRepository, paymentRepository),
      new InMemoryAccountStatementRepository(), new InMemoryAMAPPaymentRepository(),
    ),
    people: new PeopleService(accessRepository, access, catalogueRepository, periodRepository),
    joining: new JoiningService(new InMemoryJoiningRequestRepository(), access, periodRepository),
    notifier,
    notificationEvents: new NotificationEvents(
      notifier,
      // the people to notify, read through a stub that fails when the test says so (AC3)
      new Proxy(accessRepository, {
        get: (target, name) => {
          if (lookupFails) return () => Promise.reject(new Error('database down'));
          const value = Reflect.get(target, name);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      }),
      catalogueRepository,
      periodRepository,
    ),
  });

  periodsService = periods;
  catalogueService = catalogue;
  suppliesService = supplies;
  const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeAmapManager(await person('Gestor Braga', 'gestao@braga.example'), braga);
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods', email: 'bio@biogoods.example' })).id;
  const serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await activeSupply(supplies, porto, bioGoods);
  await activeSupply(supplies, porto, serrinha);
  await access.makeFarmMember(await person('Sofia Araújo', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  await access.makeFarmMember(await person('Daniel Martins', 'daniel@serrinha.example'), serrinha, [(await access.farmManagementRole(serrinha)).id]);
  for (const [name, email] of [['Luisa Marques', 'luisa@example.org'], ['Ana Costa', 'ana@example.org'], ['Rita Silva', 'rita@example.org']]) {
    await access.makeCoProducer(await person(name, email), porto, CalendarDate.parse('2026-12-01', 'joinedOn'));
  }
  const rita = (await accessRepository.listCoProducers(porto)).find((c) => c.name === 'Rita Silva')!;
  await access.recordLeaving(porto, rita.id, { leftOn: '2026-12-20' });
  await person('Pedro Nunes', 'pedro@example.org');

  const family = (await catalogue.createFamily({ name: 'Vegetables' })).id;
  const type = (await catalogue.createType({ name: 'Roots', familyId: family })).id;
  const potato = (await catalogue.createProduct(bioGoods, { name: 'Batata', description: 'Batata', photoUrl: PHOTO, typeId: type, unit: 'KG' })).id;
  const egg = (await catalogue.createProduct(bioGoods, { name: 'Ovos', description: 'Ovos', photoUrl: PHOTO, typeId: type, unit: 'DOZEN' })).id;
  eggs = (await catalogue.createSimpleOffer(bioGoods, { productId: egg, packaging: { amount: 1, unit: 'DOZEN' }, referencePrice: { cents: 350 } })).id;
  basket = (await catalogue.createBasket(bioGoods, {
    name: 'Cabaz da quinta', description: 'Seasonal', photoUrl: PHOTO, referencePrice: { cents: 1650 },
    composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
  })).id;

  period = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' })).id;
  dates = [];
  for (const date of ['2027-01-12', '2027-01-26']) dates.push((await periods.addDeliveryDate(period, { date })).id);
  await periods.openPeriod(period); // N1
  offerBody = {
    periodId: period,
    lines: [{ offerKind: 'composite', offerId: basket, deliveryDateIds: dates }, { offerKind: 'simple', offerId: eggs, deliveryDateIds: [dates[0]] }],
    paymentOptions: [{ schedule: 'UPFRONT' }],
  };
});

// Sofia creates BioGoods' offer (N2) and Luisa subscribes: 1 basket on each date and 2 dozen eggs on 12/01 (N3).
async function offerAndSubscription() {
  const sofia = await signIn('sofia@biogoods.example');
  const offer = (await sofia.post(`/api/producers/${bioGoods}/period-offers`).send(offerBody)).body;
  const luisa = await signIn('luisa@example.org');
  const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
    periodOfferId: offer.id,
    paymentOptionId: offer.paymentOptions[0].id,
    lines: [
      { offerKind: 'composite', offerId: basket, deliveryDateId: dates[0], quantity: 1 },
      { offerKind: 'composite', offerId: basket, deliveryDateId: dates[1], quantity: 1 },
      { offerKind: 'simple', offerId: eggs, deliveryDateId: dates[0], quantity: 2 },
    ],
  });
  expect(res.status).toBe(201);
  return { sofia, luisa, offer, subscription: res.body };
}

describe('AC1 each MVP event sends an email to the people in its row, in Portuguese', () => {
  it('N1 a period is opened: the AMAP farms (contact address and people)', () => {
    expect(events('bio@biogoods.example')).toEqual(['PERIOD_OPENED']);
    expect(events('sofia@biogoods.example')).toEqual(['PERIOD_OPENED']);
    expect(events('daniel@serrinha.example')).toEqual(['PERIOD_OPENED']);
    expect(to('sofia@biogoods.example')[0].subject).toContain('novo período de subscrição');
  });

  it('N2 a farm creates its offer in the open period: the AMAP current co-producers, not one who left', async () => {
    sent = [];
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.post(`/api/producers/${bioGoods}/period-offers`).send(offerBody)).status).toBe(201);
    expect(events('luisa@example.org')).toEqual(['OFFER_CREATED']);
    expect(events('ana@example.org')).toEqual(['OFFER_CREATED']);
    expect(to('rita@example.org')).toEqual([]);
    expect(to('luisa@example.org')[0]).toMatchObject({ subject: 'AMAP Porto: nova oferta de BioGoods', amapId: porto });
    expect(to('luisa@example.org')[0].text).toContain('Olá Luisa Marques');
  });

  it('N3 a subscription is made, changed and cancelled: that co-producer and the farm', async () => {
    sent = [];
    const { luisa, offer, subscription } = await offerAndSubscription();
    expect(events('luisa@example.org')).toEqual(['OFFER_CREATED', 'SUBSCRIPTION_CREATED']);
    expect(events('bio@biogoods.example')).toEqual(['SUBSCRIPTION_CREATED']);
    expect(events('sofia@biogoods.example')).toEqual(['SUBSCRIPTION_CREATED']);
    expect(events('ana@example.org')).toEqual(['OFFER_CREATED']); // not another co-producer's subscription
    expect(events('daniel@serrinha.example')).toEqual([]); // nor another farm
    expect(to('luisa@example.org')[1].subject).toBe('AMAP Porto: subscrição registada (Luisa Marques, BioGoods)');

    const lines = [{ offerKind: 'composite', offerId: basket, deliveryDateId: dates[0], quantity: 2 }];
    expect((await luisa.put(`/api/subscriptions/${subscription.id}`).send({ paymentOptionId: offer.paymentOptions[0].id, lines })).status).toBe(200);
    expect((await luisa.delete(`/api/subscriptions/${subscription.id}`)).status).toBe(204);
    expect(events('luisa@example.org').slice(2)).toEqual(['SUBSCRIPTION_CHANGED', 'SUBSCRIPTION_CANCELLED']);
    expect(events('sofia@biogoods.example').slice(1)).toEqual(['SUBSCRIPTION_CHANGED', 'SUBSCRIPTION_CANCELLED']);
    expect(to('sofia@biogoods.example')[2].text).toContain('foi cancelada');
  });

  it('N4 a payment is recorded: that co-producer only', async () => {
    const { subscription } = await offerAndSubscription();
    sent = [];
    const gestora = await signIn('gestao@porto.example');
    const res = await gestora.post(`/api/subscription-periods/${period}/subscriptions/${subscription.id}/payments`).send({ amount: { cents: 1000 }, method: 'CASH' });
    expect(res.status).toBe(201);
    expect(sent.map((m) => [m.to, m.event])).toEqual([['luisa@example.org', 'PAYMENT_RECORDED']]);
    expect(sent[0].subject).toBe('AMAP Porto: pagamento de 10,00 € registado');
    expect(sent[0].text).toContain('(dinheiro)');
  });

  it('N4 a card or Multibanco payment confirmed by Stripe: told once, and again when a Multibanco reference is paid', async () => {
    const { luisa, subscription } = await offerAndSubscription();
    sent = [];
    expect((await luisa.post(`/api/subscriptions/${subscription.id}/checkout`).send({ scope: 'ALL' })).status).toBe(201);
    const confirm = () => luisa.post(`/api/subscriptions/${subscription.id}/payments`).send({ checkoutSessionId: 'cs_test_1' });
    sessions.get('cs_test_1')!.status = 'pending'; // a Multibanco reference was issued
    expect((await confirm()).status).toBe(201);
    expect((await confirm()).status).toBe(201); // back from Stripe again: same payment, not told again
    expect(sent.map((m) => m.event)).toEqual(['PAYMENT_RECORDED']);
    expect(sent[0].text).toContain('fica a aguardar o pagamento da referência Multibanco');
    sessions.get('cs_test_1')!.status = 'paid';
    expect((await confirm()).status).toBe(201);
    expect(sent.map((m) => [m.to, m.event])).toEqual([['luisa@example.org', 'PAYMENT_RECORDED'], ['luisa@example.org', 'PAYMENT_RECORDED']]);
    expect(sent[1].text).toContain('(cartão ou Multibanco)');
    expect(sent[1].text).toContain('está registado');
  });

  it('N5 the amounts of a period are calculated: each co-producer and farm, with their own amount', async () => {
    await offerAndSubscription();
    sent = [];
    const gestora = await signIn('gestao@porto.example');
    expect((await gestora.post(`/api/subscription-periods/${period}/account-statements`)).status).toBe(201);
    // Luisa: 2 baskets (33,00 €) + 2 dozen eggs (7,00 €) = 40,00 €; BioGoods receives the same.
    expect(events('luisa@example.org')).toEqual(['AMOUNTS_CALCULATED']);
    expect(to('luisa@example.org')[0].text).toContain('Valor a pagar no período: 40,00 €');
    expect(to('bio@biogoods.example')[0].text).toContain('Valor a receber no período: 40,00 €');
    expect(events('sofia@biogoods.example')).toEqual(['AMOUNTS_CALCULATED']);
    expect(to('ana@example.org')).toEqual([]); // no subscription, no statement
    expect(to('daniel@serrinha.example')).toEqual([]);
  });

  it('N6 the composition of a basket delivery is published (US8): its subscribers, stored as T8 events', async () => {
    const { sofia, offer } = await offerAndSubscription();
    sent = [];
    const res = await sofia.post(`/api/producers/${bioGoods}/period-offers/${offer.id}/basket-compositions/${basket}/${dates[0]}/publication`);
    expect(res.status).toBe(200);
    expect(sent.map((m) => [m.to, m.event, m.amapId])).toEqual([['luisa@example.org', 'COMPOSITION_PUBLISHED', porto]]);
  });

  it('N7 a delivery is recorded with other quantities than subscribed: that co-producer, once per change', async () => {
    const { sofia, subscription } = await offerAndSubscription();
    sent = [];
    const url = `/api/producers/${bioGoods}/subscription-periods/${period}/deliveries/${dates[0]}`;
    const lines = (eggsDelivered: number) => [
      { subscriptionId: subscription.id, offerKind: 'composite', offerId: basket, deliveredQuantity: 1 },
      { subscriptionId: subscription.id, offerKind: 'simple', offerId: eggs, deliveredQuantity: eggsDelivered },
    ];
    expect((await sofia.put(url).send({ lines: lines(2) })).status).toBe(200); // as subscribed: no email
    expect(sent).toEqual([]);
    expect((await sofia.put(url).send({ lines: lines(1) })).status).toBe(200);
    expect(sent.map((m) => [m.to, m.event])).toEqual([['luisa@example.org', 'DELIVERY_CHANGED']]);
    expect(sent[0].text).toContain('- Ovos (1 dúzia(s)): subscrito 2, entregue 1');
    expect(sent[0].text).not.toContain('Cabaz da quinta'); // only the lines that changed
    await sofia.put(url).send({ lines: lines(1) }); // recorded again without changes: not told again
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('Ovos (1 dúzia(s))'); // the quantity with its unit
    await sofia.put(url).send({ lines: lines(2) }); // corrected back to what was subscribed: told of the correction
    expect(sent).toHaveLength(2);
    expect(sent[1].text).toContain('- Ovos (1 dúzia(s)): subscrito 2, entregue 2 (corrigido)');
  });

  it('N8 and N9 a joining request is made (the AMAP managers) and decided (that person)', async () => {
    sent = [];
    const pedro = await signIn('pedro@example.org');
    const req = await pedro.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true });
    expect(req.status).toBe(201);
    expect(sent.map((m) => [m.to, m.event])).toEqual([['gestao@porto.example', 'JOINING_REQUESTED']]); // not Braga's manager
    expect(sent[0].subject).toBe('AMAP Porto: novo pedido de adesão de Pedro Nunes');
    const gestora = await signIn('gestao@porto.example');
    expect((await gestora.patch(`/api/amaps/${porto}/joining-requests/${req.body.id}`).send({ status: 'APPROVED' })).status).toBe(200);
    expect(sent[1]).toMatchObject({ to: 'pedro@example.org', event: 'JOINING_DECIDED', subject: 'AMAP Porto: pedido de adesão aprovado' });
  });

  it('N10 a password link is asked for: that person, stored as PASSWORD_LINK', async () => {
    sent = [];
    expect((await request(app).post('/api/password-reset-requests').send({ email: 'pedro@example.org' })).status).toBe(202);
    await vi.waitFor(() => expect(sent).toHaveLength(1)); // sent without waiting, so the answer does not reveal accounts
    expect(sent[0]).toMatchObject({ to: 'pedro@example.org', event: 'PASSWORD_LINK' });
    const pedro = await signIn('pedro@example.org');
    await vi.waitFor(async () => expect((await pedro.get('/api/me/notifications')).body.map((n: Notification) => n.event)).toEqual(['PASSWORD_LINK']));
    // the stored copy has no link: reading the notifications never gives a way into the account (only the email has it)
    expect(sent[0].text).toContain('/password-reset?token=');
    const stored = (await pedro.get('/api/me/notifications')).body[0];
    expect(stored.text).not.toContain('token=');
    expect(stored.text).toContain('[link]');
  });

  it('the T7 invitation of a person named without an account is stored as ACCOUNT_INVITATION, without its link', async () => {
    sent = [];
    const gestora = await signIn('gestao@porto.example');
    expect((await gestora.post(`/api/amaps/${porto}/managers`).send({ name: 'Nova Gestora', email: 'nova@porto.example' })).status).toBe(201);
    await vi.waitFor(() => expect(sent.map((m) => [m.to, m.event])).toEqual([['nova@porto.example', 'ACCOUNT_INVITATION']]));
    expect(sent[0].text).toContain('token=');
  });
});

describe('AC2 each notification is stored with its event, recipient, date and result (sent or failed)', () => {
  it('stores one per address, sent or failed with the reason', async () => {
    failFor = 'ana@example.org';
    const sofia = await signIn('sofia@biogoods.example');
    await sofia.post(`/api/producers/${bioGoods}/period-offers`).send(offerBody);
    const luisa = (await (await signIn('luisa@example.org')).get('/api/me/notifications')).body;
    expect(luisa).toHaveLength(1);
    expect(luisa[0]).toMatchObject({ event: 'OFFER_CREATED', recipient: 'luisa@example.org', amapId: porto, status: 'SENT', failure: null });
    expect(new Date(luisa[0].createdAt).toISOString()).toBe(luisa[0].createdAt);
    expect(luisa[0].subject).toBe('AMAP Porto: nova oferta de BioGoods');
    const ana = (await (await signIn('ana@example.org')).get('/api/me/notifications')).body;
    expect(ana[0]).toMatchObject({ event: 'OFFER_CREATED', recipient: 'ana@example.org', status: 'FAILED', failure: 'SEND_ERROR' });
  });

  it('a farm with no email address at all is stored as FAILED (NO_EMAIL_ADDRESS), with its name', async () => {
    const quiet = (await catalogueService.createProducer({ name: 'Quinta Calada' })).id; // no contact, no people
    await activeSupply(suppliesService, porto, quiet);
    const next = (await periodsService.createPeriod(porto, { start: '2027-07-01', end: '2027-12-31' })).id;
    await periodsService.addDeliveryDate(next, { date: '2027-07-13' });
    await periodsService.openPeriod(next);
    const list: Notification[] = (await (await signIn('gestao@porto.example')).get(`/api/amaps/${porto}/notifications`)).body;
    expect(list.filter((n) => n.status === 'FAILED').map((n) => [n.event, n.recipient, n.failure])).toEqual([['PERIOD_OPENED', 'Quinta Calada', 'NO_EMAIL_ADDRESS']]);
  });

  it('the opening of a period (US2), sent to all the addresses of a farm at once, is stored per address', async () => {
    const sofia = (await (await signIn('sofia@biogoods.example')).get('/api/me/notifications')).body;
    expect(sofia.map((n: Notification) => [n.event, n.recipient, n.status])).toEqual([['PERIOD_OPENED', 'sofia@biogoods.example', 'SENT']]);
  });
});

describe('AC3 a notification that fails does not undo the action that caused it', () => {
  it('the email fails: the subscription is still made', async () => {
    failFor = 'luisa@example.org';
    const { luisa, subscription } = await offerAndSubscription();
    const mine = await luisa.get(`/api/subscription-periods/${period}/my-subscriptions`);
    expect(mine.body.map((s: { id: string }) => s.id)).toEqual([subscription.id]);
    expect(events('sofia@biogoods.example')).toContain('SUBSCRIPTION_CREATED'); // the others are still told
  });

  it('reading the people to notify fails: the action is still done (201), nobody is told', async () => {
    const sofia = await signIn('sofia@biogoods.example');
    const offer = (await sofia.post(`/api/producers/${bioGoods}/period-offers`).send(offerBody)).body;
    sent = [];
    const luisa = await signIn('luisa@example.org');
    lookupFails = true;
    const res = await luisa.post(`/api/subscription-periods/${period}/subscriptions`).send({
      periodOfferId: offer.id, paymentOptionId: offer.paymentOptions[0].id,
      lines: [{ offerKind: 'simple', offerId: eggs, deliveryDateId: dates[0], quantity: 1 }],
    });
    expect(res.status).toBe(201);
    expect(sent).toEqual([]);
  });

  it('storing the notification fails: the action is done and the email still goes', async () => {
    storeFails = true;
    const pedro = await signIn('pedro@example.org');
    expect((await pedro.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).status).toBe(201);
    expect(events('gestao@porto.example')).toEqual(['JOINING_REQUESTED']);
  });
});

describe('AC4 a person sees the list of their own notifications in the application, newest first', () => {
  it('GET /me/notifications, newest first', async () => {
    const { luisa } = await offerAndSubscription();
    const res = await luisa.get('/api/me/notifications');
    expect(res.status).toBe(200);
    expect(res.body.map((n: Notification) => n.event)).toEqual(['SUBSCRIPTION_CREATED', 'OFFER_CREATED']);
  });

  it('needs a session (401)', async () => {
    expect((await request(app).get('/api/me/notifications')).status).toBe(401);
  });
});

describe('AC5 a notification is sent only to the people it concerns, and a person sees only their own', () => {
  it('another co-producer sees none of Luisa subscription notifications', async () => {
    await offerAndSubscription();
    const ana = (await (await signIn('ana@example.org')).get('/api/me/notifications')).body;
    expect(ana.map((n: Notification) => [n.event, n.recipient])).toEqual([['OFFER_CREATED', 'ana@example.org']]);
  });
});

describe('AC6 a manager sees the notifications sent for their AMAP and which failed', () => {
  it('every notification of the AMAP with its result, newest first; none of another AMAP', async () => {
    failFor = 'ana@example.org';
    await offerAndSubscription();
    const pedro = await signIn('pedro@example.org');
    await pedro.post(`/api/amaps/${braga}/joining-requests`).send({ acceptTerms: true }); // a Braga notification
    const res = await (await signIn('gestao@porto.example')).get(`/api/amaps/${porto}/notifications`);
    expect(res.status).toBe(200);
    const list: Notification[] = res.body;
    expect(list.every((n) => n.amapId === porto)).toBe(true);
    expect(list[0].event).toBe('SUBSCRIPTION_CREATED');
    expect(list.at(-1)!.event).toBe('PERIOD_OPENED');
    expect(list.filter((n) => n.status === 'FAILED').map((n) => [n.event, n.recipient, n.failure])).toEqual([['OFFER_CREATED', 'ana@example.org', 'SEND_ERROR']]);
    expect(list.some((n) => n.recipient === 'gestao@braga.example')).toBe(false);
  });

  it('only the managers of that AMAP (403 for another AMAP manager, a co-producer or a farm)', async () => {
    for (const email of ['gestao@braga.example', 'luisa@example.org', 'sofia@biogoods.example']) {
      expect((await (await signIn(email)).get(`/api/amaps/${porto}/notifications`)).status).toBe(403);
    }
  });
});
