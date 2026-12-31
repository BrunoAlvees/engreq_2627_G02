import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { AccountStatementService } from '../src/domain/accountStatement.js';
import { ManagementKpiService } from '../src/domain/managementKpis.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { SupplyProducerDirectory } from '../src/notifications/supplyProducerDirectory.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryAccountStatementRepository } from '../src/repositories/inMemoryAccountStatementRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySubscriptionSource } from '../src/repositories/inMemorySubscriptionSource.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// Task T6: sign-in, sessions and who may change what (src/access/policy.ts). The rules are checked before the
// request is validated, so "allowed" here means "not 401 and not 403" (the story's own tests check the rest).

const PASSWORD = 'correct horse battery';
let app: ReturnType<typeof createApp>;
let accessRepository: InMemoryAccessRepository;
let access: AccessService;
let periods: SubscriptionPeriodService;
let porto: string;
let braga: string;
let bioGoods: string;
let serrinha: string;

const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;

// A supertest agent keeps the session cookie between calls, like a browser.
async function signIn(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/sessions').send({ email, password: PASSWORD });
  expect(res.status).toBe(201);
  return agent;
}
const allowed = (status: number) => status !== 401 && status !== 403;

beforeEach(async () => {
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const catalogue = new CatalogueService(catalogueRepository);
  periods = new SubscriptionPeriodService(
    periodRepository,
    new SupplyProducerDirectory(supplyRepository, catalogueRepository),
    { send: async () => {} },
  );
  accessRepository = new InMemoryAccessRepository();
  access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  app = createApp({
    catalogue,
    periods,
    periodOffers: new PeriodOfferService(new InMemoryPeriodOfferRepository(), catalogueRepository, periodRepository, supplyRepository),
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
    access,
    accounts: new AccountStatementService(periodRepository, new InMemorySubscriptionSource(), new InMemoryAccountStatementRepository()),
    kpis: new ManagementKpiService(periodRepository, new InMemorySubscriptionSource()),
  });

  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;

  await access.makeFairAdministrator(await person('FAIR', 'admin@fair.example'));
  await access.makeAmapManager(await person('Gestora Porto', 'gestao@porto.example'), porto);
  const sofia = await person('Sofia Araújo', 'Sofia@BioGoods.example');
  await access.makeFarmMember(sofia, bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
  await access.makeCoProducer(await person('Luisa Marques', 'luisa@example.org'), porto);
});

describe('T6 sign-in and sessions', () => {
  it('refuses the API without a session (401), except the health check', async () => {
    const res = await request(app).get('/api/amaps');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('gives the same 401 for an unknown email and a wrong password', async () => {
    const wrong = await request(app).post('/api/sessions').send({ email: 'gestao@porto.example', password: 'nope' });
    const unknown = await request(app).post('/api/sessions').send({ email: 'nobody@example.org', password: PASSWORD });
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('signs in (email in any case) with an httpOnly cookie and returns the roles', async () => {
    const res = await request(app).post('/api/sessions').send({ email: ' sofia@biogoods.EXAMPLE ', password: PASSWORD });
    expect(res.status).toBe(201);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/fairamap_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(res.body).toEqual({
      person: { id: expect.any(String), name: 'Sofia Araújo', email: 'sofia@biogoods.example' },
      fairAdministrator: false,
      managedAmaps: [],
      coProducerOf: [],
      formerCoProducerOf: [],
      farms: [
        {
          producer: { id: bioGoods, name: 'BioGoods' },
          roles: ['Gestão'],
          permissions: ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'],
        },
      ],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/scrypt|password/i);
  });

  it('GET /api/me says who is signed in; after DELETE /api/sessions/current the session no longer works', async () => {
    const agent = await signIn('luisa@example.org');
    const me = await agent.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body.coProducerOf).toEqual([{ id: porto, name: 'AMAP Porto' }]);
    expect((await agent.delete('/api/sessions/current')).status).toBe(204);
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('an expired session is refused', async () => {
    const agent = await signIn('luisa@example.org');
    const [session] = [...(accessRepository as unknown as { sessions: Map<string, { expiresAt: Date }> }).sessions.values()];
    session.expiresAt = new Date(Date.now() - 1000);
    expect((await agent.get('/api/amaps')).status).toBe(401);
  });

  it('stores the password only as a scrypt hash', async () => {
    const stored = await accessRepository.findPersonByEmail('luisa@example.org');
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(stored?.passwordHash).not.toContain(PASSWORD);
  });

  it('creating an account checks the email, the password length and that the email is free', async () => {
    await expect(access.createPerson({ name: 'X', email: 'not-an-email', password: PASSWORD })).rejects.toMatchObject({ code: 'INVALID_EMAIL' });
    await expect(access.createPerson({ name: 'X', email: 'x@example.org', password: 'short' })).rejects.toMatchObject({ code: 'WEAK_PASSWORD' });
    await expect(access.createPerson({ name: 'X', email: 'LUISA@example.org', password: PASSWORD })).rejects.toMatchObject({ status: 409 });
  });
});

describe('T6 who may change what', () => {
  it('only the FAIR administrator creates AMAPs and farms', async () => {
    const admin = await signIn('admin@fair.example');
    const manager = await signIn('gestao@porto.example');
    expect((await admin.post('/api/amaps').send({ name: 'AMAP Lisboa' })).status).toBe(201);
    expect((await admin.post('/api/producers').send({ name: 'Quinta Nova' })).status).toBe(201);
    expect((await manager.post('/api/amaps').send({ name: 'AMAP X' })).status).toBe(403);
    expect((await manager.post('/api/producers').send({ name: 'Quinta X' })).status).toBe(403);
  });

  it("an AMAP manager runs their own AMAP's periods and producers, not another AMAP's (US2, P6)", async () => {
    const manager = await signIn('gestao@porto.example');
    const own = await manager.post(`/api/amaps/${porto}/subscription-periods`).send({ start: '2027-01-01', end: '2027-06-30' });
    expect(own.status).toBe(201);
    expect((await manager.post(`/api/subscription-periods/${own.body.id}/delivery-dates`).send({ date: '2027-01-12' })).status).toBe(201);
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' })).status).toBe(201);
    expect((await manager.post(`/api/subscription-periods/${own.body.id}/opening`).send()).status).toBe(200);

    const other = await periods.createPeriod(braga, { start: '2027-01-01', end: '2027-06-30' });
    expect((await manager.post(`/api/amaps/${braga}/subscription-periods`).send({ start: '2027-01-01', end: '2027-06-30' })).status).toBe(403);
    expect((await manager.post(`/api/subscription-periods/${other.id}/delivery-dates`).send({ date: '2027-01-12' })).status).toBe(403);
    expect((await manager.delete(`/api/subscription-periods/${other.id}`)).status).toBe(403);
    expect((await manager.post(`/api/subscription-periods/${other.id}/opening`).send()).status).toBe(403);
    expect((await manager.put(`/api/amaps/${braga}/producers/${bioGoods}`).send({ status: 'INVITED' })).status).toBe(403);
  });

  it("only a manager of the period's AMAP calculates and reads its amounts and balances (US5)", async () => {
    const own = await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' });
    const other = await periods.createPeriod(braga, { start: '2027-01-01', end: '2027-06-30' });
    const manager = await signIn('gestao@porto.example');
    // allowed: the draft period then gives 409 PERIOD_NOT_OPEN (the US5 tests check the rest)
    const ownRes = await manager.post(`/api/subscription-periods/${own.id}/account-statements`).send();
    expect(ownRes.status).toBe(409);
    expect(ownRes.body.error.code).toBe('PERIOD_NOT_OPEN');
    expect((await manager.post(`/api/subscription-periods/${other.id}/account-statements`).send()).status).toBe(403);
    expect((await manager.get(`/api/subscription-periods/${own.id}/account-statements`)).status).toBe(200);
    expect((await manager.get(`/api/subscription-periods/${other.id}/account-statements`)).status).toBe(403);
    // what each person owes or is owed is not read by a farm, a co-producer or FAIR
    for (const email of ['sofia@biogoods.example', 'luisa@example.org', 'admin@fair.example']) {
      const someone = await signIn(email);
      expect((await someone.post(`/api/subscription-periods/${own.id}/account-statements`).send()).status).toBe(403);
      expect((await someone.get(`/api/subscription-periods/${own.id}/account-statements`)).status).toBe(403);
    }
    expect((await request(app).post(`/api/subscription-periods/${own.id}/account-statements`).send()).status).toBe(401);
  });

  it("only a manager of the period's AMAP records and reads the payments through the AMAP (US5 Sprint 2)", async () => {
    const own = await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' });
    const other = await periods.createPeriod(braga, { start: '2027-01-01', end: '2027-06-30' });
    const manager = await signIn('gestao@porto.example');
    // allowed: an empty body then gives 422 (the US5 tests check the rest)
    expect((await manager.post(`/api/subscription-periods/${own.id}/amap-payments`).send({})).status).toBe(422);
    expect((await manager.get(`/api/subscription-periods/${own.id}/amap-payments`)).status).toBe(200);
    expect((await manager.post(`/api/subscription-periods/${other.id}/amap-payments`).send({})).status).toBe(403);
    expect((await manager.get(`/api/subscription-periods/${other.id}/amap-payments`)).status).toBe(403);
    for (const email of ['sofia@biogoods.example', 'luisa@example.org', 'admin@fair.example']) {
      const someone = await signIn(email);
      expect((await someone.post(`/api/subscription-periods/${own.id}/amap-payments`).send({})).status).toBe(403);
      expect((await someone.get(`/api/subscription-periods/${own.id}/amap-payments`)).status).toBe(403);
    }
    expect((await request(app).get(`/api/subscription-periods/${own.id}/amap-payments`)).status).toBe(401);
  });

  it("only a manager of the period's AMAP reads its management KPIs (US7, AC3)", async () => {
    const own = await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' });
    const other = await periods.createPeriod(braga, { start: '2027-01-01', end: '2027-06-30' });
    const manager = await signIn('gestao@porto.example');
    expect((await manager.get(`/api/subscription-periods/${own.id}/kpis`)).status).toBe(200);
    expect((await manager.get(`/api/subscription-periods/${other.id}/kpis`)).status).toBe(403);
    for (const email of ['sofia@biogoods.example', 'luisa@example.org', 'admin@fair.example']) {
      expect((await (await signIn(email)).get(`/api/subscription-periods/${own.id}/kpis`)).status).toBe(403);
    }
    expect((await request(app).get(`/api/subscription-periods/${own.id}/kpis`)).status).toBe(401);
  });

  it("a farm's people change only their own farm's catalogue and offers (US1, US3)", async () => {
    const sofia = await signIn('sofia@biogoods.example');
    expect(allowed((await sofia.post(`/api/producers/${bioGoods}/products`).send({})).status)).toBe(true);
    expect(allowed((await sofia.post(`/api/producers/${bioGoods}/period-offers`).send({})).status)).toBe(true);
    expect(allowed((await sofia.post('/api/product-families').send({ name: 'Legumes' })).status)).toBe(true);
    expect((await sofia.post(`/api/producers/${serrinha}/products`).send({})).status).toBe(403);
    expect((await sofia.put(`/api/producers/${serrinha}/simple-offers/x`).send({})).status).toBe(403);
    expect((await sofia.post(`/api/amaps/${porto}/subscription-periods`).send({})).status).toBe(403);    // 09/12: deleting catalogue items and uploading photos follow the same rule (CATALOGUE)
    expect(allowed((await sofia.delete(`/api/producers/${bioGoods}/products/x`)).status)).toBe(true);
    expect((await sofia.delete(`/api/producers/${serrinha}/baskets/x`)).status).toBe(403);
    expect(allowed((await sofia.post('/api/photos').set('Content-Type', 'image/png').send(Buffer.from('x'))).status)).toBe(true);
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.post('/api/photos').set('Content-Type', 'image/png').send(Buffer.from('x'))).status).toBe(403);
    // 09/12: new packaging types, like product types: the farm's people (CATALOGUE) or FAIR; not a co-producer
    expect(allowed((await sofia.post('/api/packaging-types').send({ name: 'Cesto' })).status)).toBe(true);
    expect((await luisa.post('/api/packaging-types').send({ name: 'Cesto' })).status).toBe(403);
  });

  it("a FarmRole allows only its permissions: a 'Campo' role without CATALOGUE or OFFER cannot change them", async () => {
    await accessRepository.addFarmRole({ id: 'campo', producerId: bioGoods, name: 'Campo', permissions: ['DELIVERIES'] });
    await access.makeFarmMember(await person('Rui', 'rui@biogoods.example'), bioGoods, ['campo']);
    const rui = await signIn('rui@biogoods.example');
    expect((await rui.post(`/api/producers/${bioGoods}/products`).send({})).status).toBe(403);
    expect((await rui.post(`/api/producers/${bioGoods}/period-offers`).send({})).status).toBe(403);
    expect((await rui.get(`/api/producers/${bioGoods}/catalogue`)).status).toBe(200);
  });

  it("a farm's contact email: the farm, a manager of an AMAP it supplies, or FAIR; not other managers", async () => {
    const manager = await signIn('gestao@porto.example');
    expect((await manager.patch(`/api/producers/${bioGoods}`).send({ email: 'x@example.org' })).status).toBe(403);
    await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    // T7: the manager who invited the farm types its contact email (US2, addSupplier)
    const sofia = await signIn('sofia@biogoods.example');
    expect((await manager.patch(`/api/producers/${bioGoods}`).send({ email: 'biogoods@example.org' })).status).toBe(200);
    expect((await sofia.patch(`/api/producers/${bioGoods}`).send({ email: 'sofia@example.org' })).status).toBe(200);
    expect((await sofia.patch(`/api/producers/${serrinha}`).send({ email: 'x@example.org' })).status).toBe(403);
  });

  it('a co-producer can read but not change anything yet (US4 will add its own rules)', async () => {
    const luisa = await signIn('luisa@example.org');
    expect((await luisa.get(`/api/amaps/${porto}/subscription-periods`)).status).toBe(200);
    expect((await luisa.post(`/api/amaps/${porto}/subscription-periods`).send({})).status).toBe(403);
    expect((await luisa.post(`/api/producers/${bioGoods}/products`).send({})).status).toBe(403);
  });

  it('a change with no rule is refused, even for the FAIR administrator', async () => {
    const admin = await signIn('admin@fair.example');
    expect((await admin.delete(`/api/amaps/${porto}`)).status).toBe(403);
  });
});
