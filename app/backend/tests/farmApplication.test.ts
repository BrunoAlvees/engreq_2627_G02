import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AccessService } from '../src/domain/access.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import type { EmailMessage } from '../src/domain/notification.js';
import { Notifier } from '../src/domain/notifier.js';
import { SubscriptionPeriodService } from '../src/domain/subscriptionPeriod.js';
import { SupplyService } from '../src/domain/supply.js';
import { NotificationEvents } from '../src/notifications/notificationEvents.js';
import { InMemoryAccessRepository } from '../src/repositories/inMemoryAccessRepository.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemoryNotificationRepository } from '../src/repositories/inMemoryNotificationRepository.js';
import { InMemoryPeriodOfferRepository } from '../src/repositories/inMemoryPeriodOfferRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// FR-08: a person with a farm that is not on the platform applies to an AMAP; its management decides.
const PASSWORD = 'correct horse battery';

async function setup() {
  const sent: EmailMessage[] = [];
  const catalogueRepository = new InMemoryCatalogueRepository();
  const periodRepository = new InMemorySubscriptionPeriodRepository();
  const supplyRepository = new InMemorySupplyRepository();
  const notifier = new Notifier({ send: async (m) => void sent.push(m) }, new InMemoryNotificationRepository(), 'https://fairamap.test');
  const accessRepository = new InMemoryAccessRepository();
  const access = new AccessService(accessRepository, catalogueRepository, periodRepository);
  await periodRepository.addAmap({ id: 'porto', name: 'AMAP Porto' });
  const app = createApp({
    catalogue: new CatalogueService(catalogueRepository, new InMemoryPeriodOfferRepository()),
    periods: new SubscriptionPeriodService(periodRepository, { ready: true, activeProducersOf: async () => [] }, notifier),
    supplies: new SupplyService(supplyRepository, catalogueRepository, periodRepository),
    access,
    notifier,
    notificationEvents: new NotificationEvents(notifier, accessRepository, catalogueRepository, periodRepository),
  });
  const signedIn = async (name: string, email: string) => {
    const { id } = await access.createPerson({ name, email, password: PASSWORD });
    const agent = request.agent(app);
    await agent.post('/api/sessions').send({ email, password: PASSWORD }).expect(201);
    return { agent, id };
  };
  const manager = await signedIn('Gestora', 'gestao@example.org');
  await access.makeAmapManager(manager.id, 'porto');
  const leonor = await signedIn('Leonor', 'leonor@example.org');
  await access.makeCoProducer(leonor.id, 'porto');
  const stranger = await signedIn('Rita', 'rita@example.org'); // not a member of the AMAP
  const leonorLeaves = async () => {
    const [c] = await access.coProducersOf('porto');
    await access.recordLeaving('porto', c.id, { leftOn: c.joinedOn.toString() });
  };
  return { app, sent, leonorLeaves, manager: manager.agent, leonor: leonor.agent, stranger: stranger.agent };
}
const farm = { name: 'Quinta do Vale', region: 'PORTO', mainProducts: 'Legumes da época', farmingMethod: 'ORGANIC' };
const apply = '/api/amaps/porto/farm-applications';

describe('FR-08: a new farm applies to an AMAP', () => {
  it('needs a session, a name and what the farm produces', async () => {
    const { app, leonor } = await setup();
    await request(app).post(apply).send(farm).expect(401);
    await leonor.post(apply).send({ ...farm, name: ' ' }).expect(422);
    await leonor.post(apply).send({ ...farm, mainProducts: '' }).expect(422);
    await leonor.post(apply).send({ ...farm, region: undefined }).expect(422);
    await leonor.post(apply).send({ ...farm, farmingMethod: 'maybe' }).expect(422);
    await leonor.post('/api/amaps/unknown/farm-applications').send(farm).expect(403);
    expect((await leonor.get('/api/me')).body.farms).toEqual([]);
  });

  it('is only for a person already accepted in that AMAP', async () => {
    const { stranger, manager } = await setup();
    await stranger.post(apply).send(farm).expect(403);
    expect((await manager.get(apply)).body).toEqual([]);
  });

  it('registers nothing while it waits, and tells the managers', async () => {
    const { sent, leonor, manager } = await setup();
    const res = await leonor.post(apply).send(farm).expect(201);
    expect(res.body).toMatchObject({ farmName: 'Quinta do Vale', status: 'PENDING' });
    expect((await leonor.get('/api/me')).body.farms).toEqual([]); // no producer area yet
    expect((await manager.get('/api/producers')).body).toEqual([]);
    expect((await manager.get(apply)).body[0].person).toEqual({ name: 'Leonor', email: 'leonor@example.org' });
    expect(sent.map((m) => m.to)).toEqual(['gestao@example.org']);
    expect(sent[0].text).toContain('https://fairamap.test/farms?amap=porto');
    expect((await leonor.post(apply).send(farm)).body.error.code).toBe('APPLICATION_PENDING');
  });

  it('only the management reads and approves it; then the farm exists and supplies, and the person is told', async () => {
    const { sent, leonor, manager } = await setup();
    const { body } = await leonor.post(apply).send(farm).expect(201);
    await leonor.get(apply).expect(403);
    await leonor.patch(`${apply}/${body.id}`).send({ status: 'APPROVED' }).expect(403);
    await manager.patch(`${apply}/${body.id}`).send({ status: 'APPROVED' }).expect(200);
    const mine = (await leonor.get('/api/me')).body.farms[0];
    expect(mine.producer.name).toBe('Quinta do Vale');
    expect((await leonor.get(`/api/producers/${mine.producer.id}/amaps`)).body[0]).toMatchObject({ status: 'ACTIVE', application: 'Legumes da época (modo de produção: biológico)' });
    expect(sent.at(-1)).toMatchObject({ to: 'leonor@example.org', event: 'JOINING_DECIDED' });
    expect(sent.at(-1)!.text).toContain('foi aprovada');
    expect((await manager.patch(`${apply}/${body.id}`).send({ status: 'REJECTED', reason: 'x' })).body.error.code).toBe('ALREADY_DECIDED');
  });

  it('a refusal registers nothing and is told', async () => {
    const { sent, leonor, manager } = await setup();
    const { body } = await leonor.post(apply).send(farm).expect(201);
    expect((await manager.patch(`${apply}/${body.id}`).send({ status: 'REJECTED' }).expect(422)).body.error.code).toBe('REASON_REQUIRED');
    await manager.patch(`${apply}/${body.id}`).send({ status: 'REJECTED', reason: 'Fora da região' }).expect(200);
    expect((await leonor.get('/api/me')).body.farms).toEqual([]);
    expect((await leonor.get('/api/me/farm-applications')).body[0]).toMatchObject({ status: 'REJECTED', rejectionReason: 'Fora da região' });
    expect(sent.at(-1)!.text).toContain('foi recusada. Motivo: Fora da região');
  });

  it('the management still sees the farms it rejected, with the reason and the date (T7 review)', async () => {
    const { leonor, manager } = await setup();
    const { body } = await leonor.post(apply).send(farm).expect(201);
    expect((await manager.get(`${apply}?status=REJECTED`)).body).toEqual([]);
    await manager.patch(`${apply}/${body.id}`).send({ status: 'REJECTED', reason: 'Fora da região' }).expect(200);
    expect((await manager.get(apply)).body).toEqual([]); // no longer waiting
    expect((await manager.get(`${apply}?status=REJECTED`)).body).toEqual([
      expect.objectContaining({ farmName: 'Quinta do Vale', status: 'REJECTED', rejectionReason: 'Fora da região', decidedAt: expect.any(String) }),
    ]);
    await leonor.get(`${apply}?status=REJECTED`).expect(403);
    expect((await manager.get(`${apply}?status=OTHER`).expect(422)).body.error.code).toBe('INVALID_STATUS');
  });

  it('cannot be approved if the applicant has left the AMAP meanwhile; it can be rejected (T7 review)', async () => {
    const { leonor, manager, leonorLeaves } = await setup();
    const { body } = await leonor.post(apply).send(farm).expect(201);
    await leonorLeaves();
    expect((await manager.patch(`${apply}/${body.id}`).send({ status: 'APPROVED' }).expect(409)).body.error.code).toBe('APPLICANT_LEFT');
    expect((await manager.get('/api/producers')).body).toEqual([]);
    await manager.patch(`${apply}/${body.id}`).send({ status: 'REJECTED', reason: 'Saiu da AMAP' }).expect(200);
  });
});
