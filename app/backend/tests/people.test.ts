import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { JoiningService } from '../src/domain/joiningRequest.js';
import type { EmailMessage } from '../src/domain/notification.js';
import { PeopleService } from '../src/domain/people.js';
import { PeriodOfferService } from '../src/domain/periodOffer.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryJoiningRequestRepository } from '../src/repositories/inMemoryJoiningRequestRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// Task T7 (AC10 to AC17): FAIR names the first manager of an AMAP and the first person of a farm; managers and a
// farm's people name others; a farm's people and roles; a farm applies to or is invited by an AMAP (FR-08).
// Real access rules (no openAccess): who may call what is part of the story.

const PASSWORD = 'correct horse battery';
let app: ReturnType<typeof createApp>;
let access: AccessService;
let periods: SubscriptionPeriodService;
let catalogue: CatalogueService;
let sent: EmailMessage[];
let accessRepository: InMemoryAccessRepository;
let supplyRepository: InMemorySupplyRepository;
let porto: string;
let braga: string;
let bioGoods: string;
let serrinha: string;

const person = async (name: string, email: string) => (await access.createPerson({ name, email, password: PASSWORD })).id;
async function signIn(email: string, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/api/sessions').send({ email, password });
  expect(res.status).toBe(201);
  return agent;
}
const tokenIn = (m: EmailMessage) => /token=([A-Za-z0-9_-]+)/.exec(m.text)?.[1] ?? '';

beforeEach(async () => {
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  supplyRepository = new InMemorySupplyRepository();
  accessRepository = new InMemoryAccessRepository();
  periods = new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, { send: async () => {} });
  catalogue = new CatalogueService(catalogueRepository);
  sent = [];
  access = new AccessService(accessRepository, catalogueRepository, periodRepository, {
    email: { send: async (m) => void sent.push(m) },
    appUrl: 'https://fairamap.test',
  });
  app = createApp({
    catalogue,
    periods,
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
    periodOffers: new PeriodOfferService(new InMemoryPeriodOfferRepository(), catalogueRepository, periodRepository, supplyRepository),
    access,
    joining: new JoiningService(new InMemoryJoiningRequestRepository(), access, periodRepository),
    people: new PeopleService(accessRepository, access, catalogueRepository, periodRepository),
  });
  porto = (await periods.createAmap({ name: 'AMAP Porto' })).id;
  braga = (await periods.createAmap({ name: 'AMAP Braga' })).id;
  bioGoods = (await catalogue.createProducer({ name: 'BioGoods' })).id;
  serrinha = (await catalogue.createProducer({ name: 'Quinta da Serrinha' })).id;
  await access.makeFairAdministrator(await person('Equipa FAIR', 'fair@example.org'));
});

// The farm's first person, named by FAIR: has the role "Gestão" (every permission).
async function firstFarmPerson(producerId: string, name: string, email: string) {
  const fair = await signIn('fair@example.org');
  const res = await fair.post(`/api/producers/${producerId}/members`).send({ name, email });
  expect(res.status).toBe(201);
  return res.body as { id: string; person: { id: string } };
}

describe('T7 AC10: FAIR names the first manager of an AMAP by email', () => {
  it('a person with an account becomes a manager at once; no email is needed', async () => {
    await person('Ana Gestora', 'ana@example.org');
    const fair = await signIn('fair@example.org');
    const res = await fair.post(`/api/amaps/${porto}/managers`).send({ email: ' Ana@Example.org ' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ person: { id: expect.any(String), name: 'Ana Gestora', email: 'ana@example.org' }, invited: false });
    expect(sent).toHaveLength(0);
    // the first one FAIR names is the official manager (T7 review)
    expect((await fair.get(`/api/amaps/${porto}/managers`)).body).toEqual([{ ...res.body.person, official: true, canRemove: false }]);
    const ana = await signIn('ana@example.org');
    expect((await ana.get('/api/me')).body.managedAmaps).toEqual([{ id: porto, name: 'AMAP Porto' }]);
  });

  it('a person without an account gets one and an email with a link to choose the password, then signs in', async () => {
    const fair = await signIn('fair@example.org');
    const res = await fair.post(`/api/amaps/${porto}/managers`).send({ name: 'Rita Nova', email: 'rita@example.org' });
    expect(res.status).toBe(201);
    expect(res.body.invited).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('rita@example.org');
    expect(sent[0].text).toContain('AMAP Porto');
    expect(sent[0].text).toContain('https://fairamap.test/password-reset?token=');
    expect((await request(app).post('/api/password-resets').send({ token: tokenIn(sent[0]), password: 'a new password' })).status).toBe(204);
    const rita = await signIn('rita@example.org', 'a new password');
    expect((await rita.get('/api/me')).body.managedAmaps).toEqual([{ id: porto, name: 'AMAP Porto' }]);
  });

  it('the invitation link lasts 7 days (provisional), the password link of AC9 one hour', async () => {
    const fair = await signIn('fair@example.org');
    await fair.post(`/api/amaps/${porto}/managers`).send({ name: 'Rita Nova', email: 'rita@example.org' });
    await request(app).post('/api/password-reset-requests').send({ email: 'fair@example.org' });
    await new Promise((r) => setTimeout(r, 0)); // the AC9 email is not awaited
    const tokens = [...(accessRepository as unknown as { resetTokens: Map<string, { personId: string; expiresAt: Date }> }).resetTokens.values()];
    const hoursLeft = (t: { expiresAt: Date }) => (t.expiresAt.getTime() - Date.now()) / 3_600_000;
    const rita = (await accessRepository.findPersonByEmail('rita@example.org'))!.id;
    const invitation = tokens.find((t) => t.personId === rita)!;
    const reset = tokens.find((t) => t.personId !== rita)!;
    expect(hoursLeft(invitation)).toBeGreaterThan(7 * 24 - 1);
    expect(hoursLeft(invitation)).toBeLessThanOrEqual(7 * 24);
    expect(hoursLeft(reset)).toBeLessThanOrEqual(1);
  });

  it('without an account the name is required (422); a bad email (422); twice the same person (409); unknown AMAP (404)', async () => {
    const fair = await signIn('fair@example.org');
    const noName = await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'nobody@example.org' });
    expect(noName.status).toBe(422);
    expect(noName.body.error.code).toBe('NAME_REQUIRED');
    expect((await fair.post(`/api/amaps/${porto}/managers`).send({ name: 'X', email: 'not an email' })).body.error.code).toBe('INVALID_EMAIL');
    expect((await fair.post(`/api/amaps/${porto}/managers`).send({ name: 'Rita', email: 'rita@example.org' })).status).toBe(201);
    const twice = await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'rita@example.org' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ALREADY_MANAGER');
    expect((await fair.post('/api/amaps/unknown/managers').send({ email: 'rita@example.org' })).status).toBe(404);
  });
});

describe('T7 AC11: FAIR names the first person of a farm, who gets the farm management role', () => {
  it('the person gets the role "Gestão" with every permission, and works with the farm screens', async () => {
    const added = await firstFarmPerson(bioGoods, 'Sofia', 'sofia@biogoods.example');
    expect(added).toMatchObject({
      person: { name: 'Sofia', email: 'sofia@biogoods.example' },
      roles: [{ name: 'Gestão' }],
      permissions: ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'],
      invited: true,
    });
    expect(sent[0].text).toContain('BioGoods');
    await request(app).post('/api/password-resets').send({ token: tokenIn(sent[0]), password: PASSWORD });
    const sofia = await signIn('sofia@biogoods.example');
    expect((await sofia.get('/api/me')).body.farms).toEqual([
      { producer: { id: bioGoods, name: 'BioGoods' }, roles: ['Gestão'], permissions: ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'] },
    ]);
  });

  it('a manager cannot name people of a farm nor managers of another AMAP (403); no session (401)', async () => {
    const manager = await person('Gestora', 'gestora@example.org');
    await access.makeAmapManager(manager, porto);
    const asManager = await signIn('gestora@example.org');
    expect((await asManager.post(`/api/producers/${bioGoods}/members`).send({ name: 'X', email: 'x@example.org' })).status).toBe(403);
    expect((await asManager.post(`/api/amaps/${braga}/managers`).send({ name: 'X', email: 'x@example.org' })).status).toBe(403);
    expect((await asManager.get(`/api/producers/${bioGoods}/members`)).status).toBe(403);
    expect((await request(app).post(`/api/producers/${bioGoods}/members`).send({ email: 'x@example.org' })).status).toBe(401);
  });
});

describe('T7 AC12: a manager adds another manager; a farm person with MEMBERS adds another person', () => {
  it('a manager of Porto names another manager of Porto, not of Braga', async () => {
    await access.makeAmapManager(await person('Gestora', 'gestora@example.org'), porto);
    const manager = await signIn('gestora@example.org');
    const res = await manager.post(`/api/amaps/${porto}/managers`).send({ name: 'Paulo', email: 'paulo@example.org' });
    expect(res.status).toBe(201);
    expect((await manager.get(`/api/amaps/${porto}/managers`)).body.map((p: { name: string }) => p.name)).toEqual(['Gestora', 'Paulo']);
    expect((await manager.post(`/api/amaps/${braga}/managers`).send({ email: 'paulo@example.org' })).status).toBe(403);
    expect((await manager.get(`/api/amaps/${braga}/managers`)).status).toBe(403);
  });

  it("a farm's person with MEMBERS adds a person with the roles chosen; the roles must be the farm's (422)", async () => {
    await access.makeFarmMember(await person('Sofia', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
    const sofia = await signIn('sofia@biogoods.example');
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    const res = await sofia.post(`/api/producers/${bioGoods}/members`).send({ name: 'Tiago', email: 'tiago@example.org', roleIds: [field.id] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ person: { name: 'Tiago' }, roles: [{ id: field.id, name: 'Campo' }], permissions: ['DELIVERIES'] });
    const otherFarmRole = (await access.farmManagementRole(serrinha)).id;
    const bad = await sofia.post(`/api/producers/${bioGoods}/members`).send({ name: 'Ze', email: 'ze@example.org', roleIds: [otherFarmRole] });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_ROLES');
    expect((await sofia.post(`/api/producers/${bioGoods}/members`).send({ name: 'Ze', email: 'ze@example.org', roleIds: [] })).status).toBe(422);
    const twice = await sofia.post(`/api/producers/${bioGoods}/members`).send({ email: 'tiago@example.org', roleIds: [field.id] });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ALREADY_FARM_MEMBER');
    // Tiago (DELIVERIES only) cannot add people, nor Sofia to another farm
    await request(app).post('/api/password-resets').send({ token: tokenIn(sent[0]), password: PASSWORD });
    const tiago = await signIn('tiago@example.org');
    expect((await tiago.post(`/api/producers/${bioGoods}/members`).send({ email: 'x@example.org', name: 'X', roleIds: [field.id] })).status).toBe(403);
    expect((await sofia.post(`/api/producers/${serrinha}/members`).send({ email: 'x@example.org', name: 'X' })).status).toBe(403);
  });
});

describe("T7 AC15 to AC17: a farm's people and roles", () => {
  let sofia: ReturnType<typeof request.agent>;
  let sofiaMember: string;
  let gestao: string;

  beforeEach(async () => {
    gestao = (await access.farmManagementRole(bioGoods)).id;
    sofiaMember = (await access.makeFarmMember(await person('Sofia', 'sofia@biogoods.example'), bioGoods, [gestao])).id;
    sofia = await signIn('sofia@biogoods.example');
  });

  it("AC15: shows the farm's people with the roles and permissions of each, and its roles with how many have each", async () => {
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [field.id]);
    const people = await sofia.get(`/api/producers/${bioGoods}/members`);
    expect(people.status).toBe(200);
    expect(people.body).toEqual([
      { id: expect.any(String), person: { id: expect.any(String), name: 'Ana', email: 'ana@biogoods.example' }, roles: [{ id: field.id, name: 'Campo' }], permissions: ['DELIVERIES'] },
      { id: sofiaMember, person: { id: expect.any(String), name: 'Sofia', email: 'sofia@biogoods.example' }, roles: [{ id: gestao, name: 'Gestão' }], permissions: ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'] },
    ]);
    const roles = (await sofia.get(`/api/producers/${bioGoods}/farm-roles`)).body;
    expect(roles).toEqual([
      { id: field.id, producerId: bioGoods, name: 'Campo', permissions: ['DELIVERIES'], people: 1 },
      { id: gestao, producerId: bioGoods, name: 'Gestão', permissions: ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'], people: 1 },
    ]);
  });

  it('AC15: only the farm\'s people with MEMBERS (or FAIR, for the people) read them', async () => {
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [field.id]);
    const ana = await signIn('ana@biogoods.example');
    expect((await ana.get(`/api/producers/${bioGoods}/members`)).status).toBe(403);
    expect((await ana.get(`/api/producers/${bioGoods}/farm-roles`)).status).toBe(403);
    expect((await sofia.get(`/api/producers/${serrinha}/members`)).status).toBe(403);
    const fair = await signIn('fair@example.org');
    expect((await fair.get(`/api/producers/${bioGoods}/members`)).status).toBe(200);
    expect((await fair.get(`/api/producers/${bioGoods}/farm-roles`)).status).toBe(403); // the roles are the farm's
  });

  it('AC16: creates a role with chosen permissions, changes it, and deletes a role no one has', async () => {
    const created = await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: ' Vendas ', permissions: ['OFFER', 'CATALOGUE'] });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), producerId: bioGoods, name: 'Vendas', permissions: ['CATALOGUE', 'OFFER'], people: 0 });
    const changed = await sofia.put(`/api/producers/${bioGoods}/farm-roles/${created.body.id}`).send({ name: 'Loja', permissions: ['OFFER'] });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ name: 'Loja', permissions: ['OFFER'] });
    expect((await sofia.delete(`/api/producers/${bioGoods}/farm-roles/${created.body.id}`)).status).toBe(204);
    expect((await sofia.get(`/api/producers/${bioGoods}/farm-roles`)).body.map((r: { name: string }) => r.name)).toEqual(['Gestão']);
  });

  it('AC16: refuses a role in use (409), a repeated name (409), no permissions or an unknown one (422), no name (422)', async () => {
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [field.id]);
    const inUse = await sofia.delete(`/api/producers/${bioGoods}/farm-roles/${field.id}`);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.code).toBe('ROLE_IN_USE');
    const taken = await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['OFFER'] });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('ROLE_NAME_TAKEN');
    const shop = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Loja', permissions: ['OFFER'] })).body;
    const renamedOnto = await sofia.put(`/api/producers/${bioGoods}/farm-roles/${shop.id}`).send({ name: 'Campo', permissions: ['OFFER'] });
    expect(renamedOnto.body.error.code).toBe('ROLE_NAME_TAKEN');
    // capitals do not make another name (T7 review); a role may change the capitals of its own
    expect((await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'CAMPO', permissions: ['OFFER'] })).body.error.code).toBe('ROLE_NAME_TAKEN');
    expect((await sofia.put(`/api/producers/${bioGoods}/farm-roles/${shop.id}`).send({ name: 'campo', permissions: ['OFFER'] })).body.error.code).toBe('ROLE_NAME_TAKEN');
    expect((await sofia.put(`/api/producers/${bioGoods}/farm-roles/${shop.id}`).send({ name: 'LOJA', permissions: ['OFFER'] })).status).toBe(200);
    // the management role's name is kept for it, in any case
    expect((await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'gestão', permissions: ['OFFER'] })).body.error.code).toBe('ROLE_NAME_TAKEN');
    for (const permissions of [[], ['FLY'], 'OFFER', undefined]) {
      const bad = await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'X', permissions });
      expect(bad.status).toBe(422);
      expect(bad.body.error.code).toBe('INVALID_PERMISSIONS');
    }
    expect((await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: ' ', permissions: ['OFFER'] })).body.error.code).toBe('INVALID_FIELD');
    expect((await sofia.put(`/api/producers/${bioGoods}/farm-roles/unknown`).send({ name: 'X', permissions: ['OFFER'] })).status).toBe(404);
  });

  it("AC17: changes a person's roles and removes a person; the person loses the farm's permissions at once", async () => {
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    const ana = (await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [field.id])).id;
    const anaSession = await signIn('ana@biogoods.example');
    const changed = await sofia.put(`/api/producers/${bioGoods}/members/${ana}`).send({ roleIds: [field.id, gestao] });
    expect(changed.status).toBe(200);
    expect(changed.body.permissions).toEqual(['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS']);
    expect((await anaSession.get(`/api/producers/${bioGoods}/members`)).status).toBe(200);
    expect((await sofia.delete(`/api/producers/${bioGoods}/members/${ana}`)).status).toBe(204);
    expect((await anaSession.get(`/api/producers/${bioGoods}/members`)).status).toBe(403);
    expect((await anaSession.get('/api/me')).body.farms).toEqual([]);
    expect((await sofia.get(`/api/producers/${bioGoods}/members`)).body).toHaveLength(1);
    expect((await sofia.delete(`/api/producers/${bioGoods}/members/${ana}`)).status).toBe(404);
  });

  it('AC17: the farm always keeps one person with MEMBERS: removing, changing roles or the role itself is refused (409)', async () => {
    const field = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Campo', permissions: ['DELIVERIES'] })).body;
    const removeLast = await sofia.delete(`/api/producers/${bioGoods}/members/${sofiaMember}`);
    expect(removeLast.status).toBe(409);
    expect(removeLast.body.error.code).toBe('LAST_MEMBERS_PERSON');
    expect((await sofia.put(`/api/producers/${bioGoods}/members/${sofiaMember}`).send({ roleIds: [field.id] })).body.error.code).toBe('LAST_MEMBERS_PERSON');
    // a role with MEMBERS that is the only one giving it: taking MEMBERS out of it is refused too
    const team = (await sofia.post(`/api/producers/${bioGoods}/farm-roles`).send({ name: 'Equipa', permissions: ['MEMBERS'] })).body;
    await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [team.id]);
    expect((await sofia.delete(`/api/producers/${bioGoods}/members/${sofiaMember}`)).status).toBe(204);
    expect((await (await signIn('ana@biogoods.example')).put(`/api/producers/${bioGoods}/farm-roles/${team.id}`).send({ name: 'Equipa', permissions: ['OFFER'] })).body.error.code).toBe('LAST_MEMBERS_PERSON');
  });

  it('AC16 (provisional): the management role "Gestão" cannot be changed or deleted (409)', async () => {
    const changed = await sofia.put(`/api/producers/${bioGoods}/farm-roles/${gestao}`).send({ name: 'Chefia', permissions: ['OFFER'] });
    expect(changed.status).toBe(409);
    expect(changed.body.error.code).toBe('MANAGEMENT_ROLE_FIXED');
    expect((await sofia.delete(`/api/producers/${bioGoods}/farm-roles/${gestao}`)).body.error.code).toBe('MANAGEMENT_ROLE_FIXED');
  });

  it('AC17: with a second person with MEMBERS, a person can leave the farm', async () => {
    await access.makeFarmMember(await person('Ana', 'ana@biogoods.example'), bioGoods, [gestao]);
    expect((await sofia.delete(`/api/producers/${bioGoods}/members/${sofiaMember}`)).status).toBe(204);
  });
});

describe('T7 AC13, AC14: a farm applies to an AMAP or is invited; it supplies only after the other side accepts', () => {
  let sofia: ReturnType<typeof request.agent>;
  let manager: ReturnType<typeof request.agent>;
  const status = async (amap: string, producer: string) =>
    (await manager.get(`/api/amaps/${amap}/producers`)).body.find((s: { producer: { id: string } }) => s.producer.id === producer);

  beforeEach(async () => {
    await access.makeFarmMember(await person('Sofia', 'sofia@biogoods.example'), bioGoods, [(await access.farmManagementRole(bioGoods)).id]);
    await access.makeAmapManager(await person('Gestora', 'gestora@example.org'), porto);
    sofia = await signIn('sofia@biogoods.example');
    manager = await signIn('gestora@example.org');
  });

  it('AC13: the farm applies saying what it produces and how; the manager sees it and approves: the farm is active', async () => {
    const applied = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: ' Legumes biológicos, sem estufa. ' });
    expect(applied.status).toBe(201);
    expect(applied.body).toEqual({ producerId: bioGoods, amapId: porto, status: 'APPLIED', active: false, application: 'Legumes biológicos, sem estufa.', rejectionReason: null, rejectedAt: null });
    expect(await status(porto, bioGoods)).toMatchObject({ status: 'APPLIED', active: false, application: 'Legumes biológicos, sem estufa.' });
    const approved = await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'ACTIVE' });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ status: 'ACTIVE', active: true });
    expect((await sofia.get(`/api/producers/${bioGoods}/amaps`)).body).toEqual([
      { amap: { id: porto, name: 'AMAP Porto' }, status: 'ACTIVE', active: true, application: 'Legumes biológicos, sem estufa.', rejectionReason: null, rejectedAt: null },
    ]);
  });

  it('AC13: a rejection needs the reason and is kept; the farm sees it and may apply again (T7 review)', async () => {
    await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'Fruta' });
    const silent = await manager.delete(`/api/amaps/${porto}/producers/${bioGoods}`);
    expect([silent.status, silent.body.error.code]).toEqual([409, 'REASON_REQUIRED']);
    const noReason = await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'REJECTED', reason: ' ' });
    expect([noReason.status, noReason.body.error.code]).toEqual([422, 'REASON_REQUIRED']);
    expect((await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'REJECTED', reason: 'x' })).status).toBe(409);
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'REJECTED', reason: ' Já temos fruta. ' })).status).toBe(200);
    expect(await status(porto, bioGoods)).toMatchObject({ status: 'REJECTED', active: false, rejectionReason: 'Já temos fruta.', rejectedAt: expect.any(String) });
    expect((await sofia.get(`/api/producers/${bioGoods}/amaps`)).body[0]).toMatchObject({ status: 'REJECTED', rejectionReason: 'Já temos fruta.' });
    // nobody else sees the rejection
    await person('Rita', 'rita@example.org');
    const rita = await signIn('rita@example.org');
    expect((await rita.get(`/api/amaps/${porto}/producers`)).body).toEqual([]);
    expect((await rita.get(`/api/producers/${bioGoods}/amaps`)).body).toEqual([]);
    const again = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'Fruta biológica' });
    expect(again.body).toMatchObject({ status: 'APPLIED', rejectionReason: null });
  });

  it('AC13: the application needs its text (422); the farm cannot make itself active (409) nor apply for another farm (403)', async () => {
    const noText = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED' });
    expect(noText.status).toBe(422);
    expect(noText.body.error.code).toBe('INVALID_APPLICATION');
    expect((await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'x'.repeat(1001) })).status).toBe(422);
    const selfActive = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'ACTIVE' });
    expect(selfActive.status).toBe(409);
    expect(selfActive.body.error.code).toBe('INVALID_SUPPLY_CHANGE');
    await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'Fruta' });
    expect((await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'ACTIVE' })).status).toBe(409);
    expect((await sofia.put(`/api/producers/${serrinha}/amaps/${porto}`).send({ status: 'APPLIED', application: 'x' })).status).toBe(403);
    // a manager of another AMAP cannot decide it
    await access.makeAmapManager(await person('Gestor Braga', 'braga@example.org'), braga);
    const bragaManager = await signIn('braga@example.org');
    expect((await bragaManager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'ACTIVE' })).status).toBe(403);
  });

  it('AC14: the manager invites the farm; it is not a supplier until it accepts; then it is active', async () => {
    const invited = await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    expect(invited.status).toBe(201);
    expect(invited.body).toMatchObject({ status: 'INVITED', active: false });
    const asManagerActive = await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'ACTIVE' });
    expect(asManagerActive.status).toBe(409); // only the farm accepts an invitation
    expect((await sofia.get(`/api/producers/${bioGoods}/amaps`)).body).toEqual([
      { amap: { id: porto, name: 'AMAP Porto' }, status: 'INVITED', active: false, application: null, rejectionReason: null, rejectedAt: null },
    ]);
    // not active yet: it cannot make an offer in Porto's periods (US3)
    const period = await periods.createPeriod(porto, { start: '2027-01-01', end: '2027-06-30' });
    const offer = await sofia.post(`/api/producers/${bioGoods}/period-offers`).send({ periodId: period.id, lines: [], paymentOptions: [] });
    expect(offer.body.error.code).toBe('NOT_AN_AMAP_SUPPLIER');
    const accepted = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'ACTIVE' });
    expect(accepted.status).toBe(200);
    expect(await status(porto, bioGoods)).toMatchObject({ status: 'ACTIVE', active: true });
  });

  it('AC13, AC14: the farm withdraws its application or corrects its text; the manager withdraws an invitation', async () => {
    await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'Fruta' });
    const corrected = await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: 'Fruta e legumes' });
    expect(corrected.status).toBe(200);
    expect(await status(porto, bioGoods)).toMatchObject({ status: 'APPLIED', application: 'Fruta e legumes' });
    expect((await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'APPLIED', application: ' ' })).status).toBe(422);
    expect((await sofia.delete(`/api/producers/${bioGoods}/amaps/${porto}`)).status).toBe(204);
    expect(await status(porto, bioGoods)).toBeUndefined();
    await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    expect((await manager.delete(`/api/amaps/${porto}/producers/${bioGoods}`)).status).toBe(204);
    expect((await sofia.get(`/api/producers/${bioGoods}/amaps`)).body).toEqual([]);
  });

  it('P6 with T7: the manager makes an accepted farm inactive and active again; only accepted links can', async () => {
    await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INACTIVE' })).status).toBe(409);
    await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'ACTIVE' });
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INACTIVE' })).body.status).toBe('INACTIVE');
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'ACTIVE' })).body.status).toBe('ACTIVE');
  });

  it('a change is written only if the link is still as it was read: the other side cannot be overwritten', async () => {
    const link = { producerId: bioGoods, amapId: porto, status: 'APPLIED' as const, application: 'Fruta' };
    expect(await supplyRepository.save(link, undefined)).toMatchObject({ created: true });
    expect(await supplyRepository.save({ ...link, status: 'INVITED', application: null }, undefined)).toBeUndefined();
    expect(await supplyRepository.save({ ...link, status: 'ACTIVE' }, 'INVITED')).toBeUndefined();
    expect(await supplyRepository.save({ ...link, status: 'ACTIVE' }, 'APPLIED')).toMatchObject({ created: false });
    expect(await supplyRepository.deletePending(bioGoods, porto)).toBe(false); // ACTIVE now
  });

  it('AC14: the farm declines the invitation (the link is removed); an active farm cannot be removed, only made inactive (409)', async () => {
    await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    expect((await sofia.delete(`/api/producers/${bioGoods}/amaps/${porto}`)).status).toBe(204);
    expect(await status(porto, bioGoods)).toBeUndefined();
    expect((await sofia.delete(`/api/producers/${bioGoods}/amaps/${porto}`)).status).toBe(404);
    await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INVITED' });
    await sofia.put(`/api/producers/${bioGoods}/amaps/${porto}`).send({ status: 'ACTIVE' });
    const removeActive = await manager.delete(`/api/amaps/${porto}/producers/${bioGoods}`);
    expect(removeActive.status).toBe(409);
    expect(removeActive.body.error.code).toBe('SUPPLY_NOT_PENDING');
    expect((await manager.put(`/api/amaps/${porto}/producers/${bioGoods}`).send({ status: 'INACTIVE' })).body.status).toBe('INACTIVE');
  });
});

describe('T7 review: the official manager removes the other managers', () => {
  const managers = async (agent: ReturnType<typeof request.agent>) =>
    (await agent.get(`/api/amaps/${porto}/managers`)).body as { id: string; name: string; official: boolean; canRemove: boolean }[];

  it('removes any other manager, whoever named them, who loses the access at once; not themselves', async () => {
    const fair = await signIn('fair@example.org');
    const official = await person('Oficial', 'oficial@example.org');
    await person('Outra FAIR', 'outra@example.org');
    await person('Paulo', 'paulo@example.org');
    await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'oficial@example.org' });
    await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'outra@example.org' });
    const boss = await signIn('oficial@example.org');
    const paulo = (await boss.post(`/api/amaps/${porto}/managers`).send({ email: 'paulo@example.org' })).body.person.id as string;

    const list = await managers(boss);
    expect(list.map((m) => [m.name, m.official, m.canRemove])).toEqual([['Oficial', true, false], ['Outra FAIR', false, true], ['Paulo', false, true]]);
    expect((await boss.delete(`/api/amaps/${porto}/managers/${official}`)).body.error.code).toBe('OFFICIAL_MANAGER_STAYS');

    const pauloSession = await signIn('paulo@example.org');
    await person('Zita', 'zita@example.org');
    const zita = (await pauloSession.post(`/api/amaps/${porto}/managers`).send({ email: 'zita@example.org' })).body.person.id as string;
    expect((await managers(pauloSession)).some((m) => m.canRemove)).toBe(false);
    expect((await pauloSession.delete(`/api/amaps/${porto}/managers/${zita}`)).body.error.code).toBe('NOT_OFFICIAL_MANAGER');
    // named by another manager, and named by FAIR
    expect((await boss.delete(`/api/amaps/${porto}/managers/${zita}`)).status).toBe(204);
    const other = list.find((m) => m.name === 'Outra FAIR')!.id;
    expect((await boss.delete(`/api/amaps/${porto}/managers/${other}`)).status).toBe(204);
    expect((await pauloSession.delete(`/api/amaps/${porto}/managers/${official}`)).body.error.code).toBe('NOT_OFFICIAL_MANAGER');
    expect((await boss.delete(`/api/amaps/${porto}/managers/${paulo}`)).status).toBe(204);
    expect((await pauloSession.get('/api/me')).body.managedAmaps).toEqual([]);
    expect((await pauloSession.get(`/api/amaps/${porto}/managers`)).status).toBe(403);
    expect((await boss.delete(`/api/amaps/${porto}/managers/${paulo}`)).status).toBe(404);
  });

  it('FAIR makes a manager the official one when the AMAP has none', async () => {
    const ana = await person('Ana', 'ana@example.org');
    await accessRepository.addAmapManager(ana, porto); // as data from before the rule
    const fair = await signIn('fair@example.org');
    expect((await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'ana@example.org' })).status).toBe(201);
    expect(await managers(fair)).toEqual([expect.objectContaining({ id: ana, official: true })]);
    expect((await fair.post(`/api/amaps/${porto}/managers`).send({ email: 'ana@example.org' })).body.error.code).toBe('ALREADY_MANAGER');
  });
});
