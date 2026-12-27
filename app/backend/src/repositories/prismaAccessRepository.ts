import { Prisma, type PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AccessRepository, FarmMember, FarmRole, Person, PersonRoles, Session } from '../domain/access.js';
import { DomainError } from '../domain/types.js';

// PostgreSQL storage of people, roles and sessions (task T6).
export class PrismaAccessRepository implements AccessRepository {
  constructor(private readonly db: PrismaClient) {}

  async addPerson(p: Person) {
    try {
      return await this.db.person.create({ data: p });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new DomainError(409, 'EMAIL_TAKEN', 'email already in use');
      }
      throw e;
    }
  }
  async findPerson(id: string) {
    return (await this.db.person.findUnique({ where: { id } })) ?? undefined;
  }
  async findPersonByEmail(email: string) {
    return (await this.db.person.findUnique({ where: { email } })) ?? undefined;
  }
  async rolesOf(personId: string): Promise<PersonRoles> {
    const [admin, managers, coProducers, members] = await Promise.all([
      this.db.fAIRAdministrator.findUnique({ where: { personId } }),
      this.db.aMAPManager.findMany({ where: { personId } }),
      this.db.coProducer.findMany({ where: { personId } }),
      this.db.farmMember.findMany({ where: { personId }, include: { roles: true } }),
    ]);
    return {
      fairAdministrator: admin !== null,
      managedAmapIds: managers.map((m) => m.amapId),
      coProducerAmapIds: coProducers.map((c) => c.amapId),
      farms: members.map((m) => ({ producerId: m.producerId, roles: m.roles })),
    };
  }
  async setFairAdministrator(personId: string) {
    await this.db.fAIRAdministrator.upsert({ where: { personId }, create: { personId }, update: {} });
  }
  async addAmapManager(personId: string, amapId: string) {
    await this.db.aMAPManager.upsert({
      where: { personId_amapId: { personId, amapId } },
      create: { id: randomUUID(), personId, amapId },
      update: {},
    });
  }
  async addCoProducer(personId: string, amapId: string) {
    await this.db.coProducer.upsert({
      where: { personId_amapId: { personId, amapId } },
      create: { id: randomUUID(), personId, amapId },
      update: {},
    });
  }
  // US4: the CoProducer (membership of one AMAP) a person is, with the person's name.
  async findCoProducer(personId: string, amapId: string) {
    const c = await this.db.coProducer.findUnique({ where: { personId_amapId: { personId, amapId } }, include: { person: true } });
    return c ? { id: c.id, name: c.person.name } : undefined;
  }
  // US8: the address of a co-producer, to tell them the composition of their basket.
  async coProducerEmail(coProducerId: string) {
    return (await this.db.coProducer.findUnique({ where: { id: coProducerId }, include: { person: true } }))?.person.email;
  }
  async addFarmRole(r: FarmRole) {
    return this.db.farmRole.create({ data: r });
  }
  async listFarmRoles(producerId: string) {
    return this.db.farmRole.findMany({ where: { producerId }, orderBy: { name: 'asc' } });
  }
  async saveFarmMember(m: FarmMember) {
    const roles = m.roleIds.map((id) => ({ id }));
    const saved = await this.db.farmMember.upsert({
      where: { personId_producerId: { personId: m.personId, producerId: m.producerId } },
      create: { id: m.id, personId: m.personId, producerId: m.producerId, roles: { connect: roles } },
      update: { roles: { set: roles } },
      include: { roles: true },
    });
    return toMember(saved);
  }
  async listFarmMembers(producerId: string) {
    const rows = await this.db.farmMember.findMany({ where: { producerId }, include: { roles: true } });
    return rows.map(toMember);
  }
  async saveSession(s: Session) {
    await this.db.session.create({ data: s });
  }
  async findSession(id: string) {
    return (await this.db.session.findUnique({ where: { id } })) ?? undefined;
  }
  async deleteSession(id: string) {
    await this.db.session.deleteMany({ where: { id } });
  }
}

const toMember = (row: { id: string; personId: string; producerId: string; roles: { id: string }[] }): FarmMember => ({
  id: row.id,
  personId: row.personId,
  producerId: row.producerId,
  roleIds: row.roles.map((r) => r.id),
});
