import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { CalendarDate } from '../src/domain/calendarDate.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { JoiningService } from '../src/domain/joiningRequest.js';
import type { EmailMessage } from '../src/domain/notification.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryJoiningRequestRepository } from '../src/repositories/inMemoryJoiningRequestRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// Task T7 (AC1 to AC9): accounts, joining an AMAP, leaving it, and a forgotten password. Real access rules
// (no openAccess): who may call what is part of the story.

const PASSWORD = 'correct horse battery';
const TODAY = '2027-01-02';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let accessRepository: InMemoryAccessRepository;
let periods: SubscriptionPeriodService;
let sent: EmailMessage[];
let porto: string;
let braga: string;
let portoPeriod: string;

const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
async function signIn(email: string, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/api/sessions').send({ email, password });
  expect(res.status).toBe(201);
  return agent;
}
async function newAccount(name: string, email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/people').send({ name, email, password: PASSWORD });
  expect(res.status).toBe(201);
  return agent;
}
const allowed = (status: number) => status !== 401 && status !== 403;

beforeEach(async () => {
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  accessRepository = new InMemoryAccessRepository();
  sent = [];
  access = new AccessService(accessRepository, catalogueRepository, periodRepository, {
    email: { send: async (m) => void sent.push(m) },
    appUrl: 'https://fairamap.test/',
    today: () => CalendarDate.parse(TODAY, 'today'),
  });
  app = createApp({
    catalogue: new CatalogueService(catalogueRepository),
    periods,
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
    access,
    joining: new JoiningService(new InMemoryJoiningRequestRepository(), access, periodRepository),
  });
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  portoPeriod = (await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-03-31' })).id;
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  await access.makeAmapManager(await person('Gestor Braga', 'gestao@braga.example'), braga);
});

describe('T7 AC1: a visitor creates an account', () => {
  it('creates the account with name, email and password (phone optional) and signs the person in', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/people').send({ name: ' Rita Sousa ', email: 'Rita@Example.org', password: PASSWORD, phone: '+351 912 345 678' });
    expect(res.status).toBe(201);
    expect(String(res.headers['set-cookie'])).toMatch(/fairamap_session=.*HttpOnly/);
    expect(res.body.person).toEqual({ id: expect.any(String), name: 'Rita Sousa', email: 'rita@example.org' });
    expect(res.body.coProducerOf).toEqual([]);
    expect((await agent.get('/api/me')).status).toBe(200);
    expect((await accessRepository.findPersonByEmail('rita@example.org'))?.phone).toBe('+351 912 345 678');
    expect(JSON.stringify(res.body)).not.toMatch(/scrypt|password/i);
  });

  it('creating an account in a browser where someone was signed in ends that session', async () => {
    await person('Rui', 'rui@example.org');
    const agent = await signIn('rui@example.org');
    const before = (await agent.get('/api/me')).body.person.email;
    expect(before).toBe('rui@example.org');
    const sessions = (accessRepository as unknown as { sessions: Map<string, { personId: string }> }).sessions;
    const rui = (await accessRepository.findPersonByEmail('rui@example.org'))!.id;
    expect([...sessions.values()].some((x) => x.personId === rui)).toBe(true);
    expect((await agent.post('/api/people').send({ name: 'Rita', email: 'rita@example.org', password: PASSWORD })).status).toBe(201);
    expect((await agent.get('/api/me')).body.person.email).toBe('rita@example.org');
    expect([...sessions.values()].some((x) => x.personId === rui)).toBe(false);
  });

  it('refuses an email already used (409), in any case', async () => {
    const res = await request(app).post('/api/people').send({ name: 'Outra', email: 'GESTAO@porto.example', password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('refuses a missing name, a bad email, a short password or a bad phone (422)', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ email: 'a@example.org', password: PASSWORD }, 'INVALID_FIELD'],
      [{ name: 'A', email: 'not-an-email', password: PASSWORD }, 'INVALID_EMAIL'],
      [{ name: 'A', email: 'a@example.org', password: 'short' }, 'WEAK_PASSWORD'],
      [{ name: 'A', email: 'a@example.org', password: PASSWORD, phone: 'call me' }, 'INVALID_PHONE'],
      [{ name: 'A'.repeat(201), email: 'a@example.org', password: PASSWORD }, 'INVALID_FIELD'],
      [{ name: 'A', email: 42, password: PASSWORD }, 'INVALID_EMAIL'],
      [{ name: 'A', email: 'a@example.org', password: PASSWORD, phone: 912345678 }, 'INVALID_PHONE'],
    ];
    for (const [body, code] of cases) {
      const res = await request(app).post('/api/people').send(body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe(code);
    }
  });
});

describe('T7 AC2 to AC5: joining an AMAP', () => {
  it('AC2: a signed-in person asks to join, accepting the terms; the request is pending', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const res = await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/amaps/${porto}/joining-requests/${res.body.id}`);
    expect(res.body).toMatchObject({ amap: { id: porto, name: 'AMAP Porto' }, status: 'PENDING', decidedAt: null });
    expect(res.body.termsAcceptedAt).toEqual(expect.any(String));
  });

  it('AC2: without accepting the terms, or twice while pending, or for an unknown AMAP, it is refused', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const noTerms = await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: 'yes' });
    expect([noTerms.status, noTerms.body.error.code]).toEqual([422, 'TERMS_NOT_ACCEPTED']);
    expect((await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).status).toBe(201);
    const twice = await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true });
    expect([twice.status, twice.body.error.code]).toEqual([409, 'REQUEST_PENDING']);
    expect((await rita.post('/api/amaps/nope/joining-requests').send({ acceptTerms: true })).status).toBe(404);
    expect((await request(app).post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).status).toBe(401);
  });

  it('AC3: only the managers of that AMAP see its requests and decide them', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    const braga = await signIn('gestao@braga.example');
    expect((await braga.get(`/api/amaps/${porto}/joining-requests`)).status).toBe(403);
    expect((await braga.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' })).status).toBe(403);
    expect((await rita.get(`/api/amaps/${porto}/joining-requests`)).status).toBe(403);
    expect((await rita.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' })).status).toBe(403);

    const manager = await signIn('gestao@porto.example');
    const pending = await manager.get(`/api/amaps/${porto}/joining-requests?status=PENDING`);
    expect(pending.status).toBe(200);
    expect(pending.body).toEqual([
      expect.objectContaining({ id, status: 'PENDING', person: { id: expect.any(String), name: 'Rita Sousa', email: 'rita@example.org', phone: null } }),
    ]);
    expect((await manager.get(`/api/amaps/${porto}/joining-requests?status=MAYBE`)).status).toBe(422);
  });

  it('AC3, AC5: a rejected request is not a membership; the person sees it rejected and may ask again', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    const manager = await signIn('gestao@porto.example');
    const res = await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'REJECTED' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('REJECTED');
    expect((await rita.get('/api/me')).body.coProducerOf).toEqual([]);
    expect((await rita.get('/api/me/joining-requests')).body).toEqual([expect.objectContaining({ id, status: 'REJECTED' })]);
    expect((await manager.get(`/api/amaps/${porto}/joining-requests?status=PENDING`)).body).toEqual([]);
    expect((await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).status).toBe(201);
  });

  it('AC3: a request is decided once; a bad decision is refused', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    const manager = await signIn('gestao@porto.example');
    expect((await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'PENDING' })).status).toBe(422);
    expect((await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' })).status).toBe(200);
    const again = await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'REJECTED' });
    expect([again.status, again.body.error.code]).toEqual([409, 'ALREADY_DECIDED']);
    expect((await manager.patch(`/api/amaps/${porto}/joining-requests/nope`).send({ status: 'APPROVED' })).status).toBe(404);
  });

  it('AC4, AC5: on approval the person is a co-producer from that day and can subscribe; a second request is refused', async () => {
    const rita = await newAccount('Rita Sousa', 'rita@example.org');
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    expect((await rita.get('/api/me/joining-requests')).body).toEqual([expect.objectContaining({ id, status: 'PENDING' })]);
    expect(allowed((await rita.post(`/api/subscription-periods/${portoPeriod}/subscriptions`).send({})).status)).toBe(false);

    const manager = await signIn('gestao@porto.example');
    expect((await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' })).status).toBe(200);

    expect((await rita.get('/api/me/joining-requests')).body).toEqual([expect.objectContaining({ id, status: 'APPROVED', decidedAt: expect.any(String) })]);
    expect((await rita.get('/api/me')).body.coProducerOf).toEqual([{ id: porto, name: 'AMAP Porto' }]);
    expect(allowed((await rita.post(`/api/subscription-periods/${portoPeriod}/subscriptions`).send({})).status)).toBe(true);
    const members = await manager.get(`/api/amaps/${porto}/co-producers`);
    expect(members.body).toEqual([expect.objectContaining({ name: 'Rita Sousa', email: 'rita@example.org', joinedOn: TODAY, leftOn: null })]);
    const again = await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true });
    expect([again.status, again.body.error.code]).toEqual([409, 'ALREADY_MEMBER']);
  });
});

describe('T7 AC7: a co-producer leaves the AMAP', () => {
  let rita: ReturnType<typeof request.agent>;
  let manager: ReturnType<typeof request.agent>;
  let coProducerId: string;
  beforeEach(async () => {
    rita = await newAccount('Rita Sousa', 'rita@example.org');
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    manager = await signIn('gestao@porto.example');
    await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' });
    coProducerId = (await manager.get(`/api/amaps/${porto}/co-producers`)).body[0].id;
  });

  it('a manager records the leaving date; the person can no longer subscribe there', async () => {
    const res = await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: TODAY });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ joinedOn: TODAY, leftOn: TODAY });
    expect((await rita.get('/api/me')).body.coProducerOf).toEqual([]);
    expect((await rita.post(`/api/subscription-periods/${portoPeriod}/subscriptions`).send({})).status).toBe(403);
    // the record stays, with both dates (brief v2 US7: average time co-producers stay)
    expect((await manager.get(`/api/amaps/${porto}/co-producers`)).body).toEqual([expect.objectContaining({ joinedOn: TODAY, leftOn: TODAY })]);
    const twice = await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: TODAY });
    expect([twice.status, twice.body.error.code]).toEqual([409, 'ALREADY_LEFT']);
  });

  it('refuses a date in the future, before joining, or not a date; only the AMAP managers may record it', async () => {
    const future = await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: '2027-01-03' });
    expect([future.status, future.body.error.code]).toEqual([422, 'LEAVING_IN_FUTURE']);
    const before = await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: '2026-12-31' });
    expect([before.status, before.body.error.code]).toEqual([422, 'LEAVING_BEFORE_JOINING']);
    expect((await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: '02/01/2027' })).status).toBe(422);
    const braga = await signIn('gestao@braga.example');
    expect((await braga.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: TODAY })).status).toBe(403);
    expect((await braga.get(`/api/amaps/${porto}/co-producers`)).status).toBe(403);
    expect((await rita.get(`/api/amaps/${porto}/co-producers`)).status).toBe(403);
    expect((await manager.patch(`/api/amaps/${porto}/co-producers/nope`).send({ leftOn: TODAY })).status).toBe(404);
  });

  it('a person who left one AMAP and is in another is no longer a co-producer of the first (US4 own-subscription checks)', async () => {
    const ritaId = (await accessRepository.findPersonByEmail('rita@example.org'))!.id;
    await access.makeCoProducer(ritaId, braga);
    await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: TODAY });
    // US4 changes, cancels and pays a subscription only for the CoProducer findCoProducer returns (requireOwn): the
    // route rule lets Rita through because she is still a co-producer of Braga, so this is what refuses Porto.
    expect(await accessRepository.findCoProducer(ritaId, porto)).toBeUndefined();
    expect(await accessRepository.findCoProducer(ritaId, braga)).toEqual(expect.objectContaining({ name: 'Rita Sousa' }));
    expect((await rita.get('/api/me')).body.coProducerOf).toEqual([{ id: braga, name: 'AMAP Braga' }]);
    // T7 review: the membership of Porto is still found, marked as left, to see and pay; changes need it active
    expect(await accessRepository.findMembership(ritaId, porto)).toMatchObject({ left: true });
  });

  it('a person who left may ask to join again; on approval they are a member again', async () => {
    await manager.patch(`/api/amaps/${porto}/co-producers/${coProducerId}`).send({ leftOn: TODAY });
    const id = (await rita.post(`/api/amaps/${porto}/joining-requests`).send({ acceptTerms: true })).body.id;
    await manager.patch(`/api/amaps/${porto}/joining-requests/${id}`).send({ status: 'APPROVED' });
    expect((await rita.get('/api/me')).body.coProducerOf).toEqual([{ id: porto, name: 'AMAP Porto' }]);
  });
});

describe('T7 AC9: a forgotten password', () => {
  const tokenOf = (m: EmailMessage) => /token=([\w-]+)/.exec(m.text)?.[1] ?? '';

  it('sends a link to the account email; the new password works, the old one and the open sessions do not', async () => {
    await person('Rita Sousa', 'rita@example.org');
    const before = await signIn('rita@example.org');
    const ask = await request(app).post('/api/password-reset-requests').send({ email: ' RITA@example.org ' });
    expect(ask.status).toBe(202);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('rita@example.org');
    expect(sent[0].text).toContain('https://fairamap.test/password-reset?token=');
    const reset = await request(app).post('/api/password-resets').send({ token: tokenOf(sent[0]), password: 'a new long password' });
    expect(reset.status).toBe(204);
    expect((await before.get('/api/me')).status).toBe(401);
    expect((await request(app).post('/api/sessions').send({ email: 'rita@example.org', password: PASSWORD })).status).toBe(401);
    await signIn('rita@example.org', 'a new long password');
  });

  it('after a new password is set, the other links sent before stop working too', async () => {
    await person('Rita Sousa', 'rita@example.org');
    await request(app).post('/api/password-reset-requests').send({ email: 'rita@example.org' });
    await request(app).post('/api/password-reset-requests').send({ email: 'rita@example.org' });
    expect((await request(app).post('/api/password-resets').send({ token: tokenOf(sent[1]), password: 'a new long password' })).status).toBe(204);
    const older = await request(app).post('/api/password-resets').send({ token: tokenOf(sent[0]), password: 'another long password' });
    expect([older.status, older.body.error.code]).toEqual([422, 'INVALID_RESET_LINK']);
  });

  it('answers 202 even when the email cannot be sent (the answer never tells who has an account)', async () => {
    await person('Rita Sousa', 'rita@example.org');
    const failing = new AccessService(accessRepository, new InMemoryCatalogueRepository(), new InMemorySubscriptionPeriodRepository(), {
      email: { send: async () => { throw new Error('SMTP down') } },
    });
    await expect(failing.requestPasswordReset({ email: 'rita@example.org' })).resolves.toBeUndefined();
  });

  it('answers the same for an email without an account, and sends nothing', async () => {
    const res = await request(app).post('/api/password-reset-requests').send({ email: 'nobody@example.org' });
    expect(res.status).toBe(202);
    expect(sent).toHaveLength(0);
  });

  it('the link works once, expires, and needs a strong password', async () => {
    await person('Rita Sousa', 'rita@example.org');
    await request(app).post('/api/password-reset-requests').send({ email: 'rita@example.org' });
    const token = tokenOf(sent[0]);
    const weak = await request(app).post('/api/password-resets').send({ token, password: 'short' });
    expect([weak.status, weak.body.error.code]).toEqual([422, 'WEAK_PASSWORD']);
    expect((await request(app).post('/api/password-resets').send({ token, password: 'a new long password' })).status).toBe(204);
    const twice = await request(app).post('/api/password-resets').send({ token, password: 'another long password' });
    expect([twice.status, twice.body.error.code]).toEqual([422, 'INVALID_RESET_LINK']);

    await request(app).post('/api/password-reset-requests').send({ email: 'rita@example.org' });
    const stored = [...(accessRepository as unknown as { resetTokens: Map<string, { expiresAt: Date; usedAt: Date | null }> }).resetTokens.values()]
      .find((t) => !t.usedAt)!;
    stored.expiresAt = new Date(Date.now() - 1000);
    const expired = await request(app).post('/api/password-resets').send({ token: tokenOf(sent[1]), password: 'a new long password' });
    expect([expired.status, expired.body.error.code]).toEqual([422, 'INVALID_RESET_LINK']);
    expect((await request(app).post('/api/password-resets').send({ token: 'made-up', password: 'a new long password' })).status).toBe(422);
  });
});
