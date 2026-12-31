import { Prisma, type PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AccessRepository, AmapManagerLink, CoProducer, FarmMember, FarmRole, PasswordResetToken, Person, PersonRoles, Session } from '../domain/access.js';
import { CalendarDate } from '../domain/calendarDate.js';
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
      this.db.coProducer.findMany({ where: { personId } }), // T7: one who left is kept apart (former)
      this.db.farmMember.findMany({ where: { personId }, include: { roles: true } }),
    ]);
    return {
      fairAdministrator: admin !== null,
      managedAmapIds: managers.map((m) => m.amapId),
      coProducerAmapIds: coProducers.filter((c) => !c.leftOn).map((c) => c.amapId),
      formerCoProducerAmapIds: coProducers.filter((c) => c.leftOn).map((c) => c.amapId),
      farms: members.map((m) => ({ producerId: m.producerId, roles: m.roles })),
    };
  }
  async setFairAdministrator(personId: string) {
    await this.db.fAIRAdministrator.upsert({ where: { personId }, create: { personId }, update: {} });
  }
  async addAmapManager(personId: string, amapId: string, link: AmapManagerLink = { addedById: null, official: false }) {
    await this.db.aMAPManager.upsert({
      where: { personId_amapId: { personId, amapId } },
      create: { id: randomUUID(), personId, amapId, ...link },
      update: {},
    });
  }
  async listAmapManagerLinks(amapId: string) {
    const rows = await this.db.aMAPManager.findMany({ where: { amapId } });
    return rows.map(({ personId, addedById, official }) => ({ personId, addedById, official }));
  }
  async setOfficialManager(personId: string, amapId: string) {
    await this.db.aMAPManager.updateMany({ where: { personId, amapId }, data: { official: true } });
  }
  async removeAmapManager(personId: string, amapId: string) {
    await this.db.aMAPManager.deleteMany({ where: { personId, amapId } });
  }
  async addCoProducer(personId: string, amapId: string, joinedOn: CalendarDate) {
    const where = { personId_amapId: { personId, amapId } };
    const current = await this.db.coProducer.findUnique({ where });
    if (!current) {
      try {
        await this.db.coProducer.create({ data: { id: randomUUID(), personId, amapId, joinedOn: joinedOn.toUtcDate() } });
      } catch (e) {
        // created at the same moment by another call: it is already there (idempotent, as before T7)
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    } else if (current.leftOn) await this.db.coProducer.update({ where, data: { joinedOn: joinedOn.toUtcDate(), leftOn: null } });
  }
  // US4: the CoProducer (membership of one AMAP) a person is, with the person's name. T7: not one who left.
  async findCoProducer(personId: string, amapId: string) {
    const c = await this.db.coProducer.findUnique({ where: { personId_amapId: { personId, amapId } }, include: { person: true } });
    return c && !c.leftOn ? { id: c.id, name: c.person.name } : undefined;
  }
  // T7 review: also a co-producer who left, to see and pay what they subscribed.
  async findMembership(personId: string, amapId: string) {
    const c = await this.db.coProducer.findUnique({ where: { personId_amapId: { personId, amapId } }, include: { person: true } });
    return c ? { id: c.id, name: c.person.name, left: c.leftOn !== null } : undefined;
  }
  async listCoProducers(amapId: string) {
    const rows = await this.db.coProducer.findMany({ where: { amapId }, include: { person: true }, orderBy: { person: { name: 'asc' } } });
    return rows.map((r) => ({ ...toCoProducer(r), name: r.person.name, email: r.person.email }));
  }
  async findCoProducerById(id: string) {
    const r = await this.db.coProducer.findUnique({ where: { id } });
    return r ? toCoProducer(r) : undefined;
  }
  async setCoProducerLeftOn(id: string, leftOn: CalendarDate) {
    const { count } = await this.db.coProducer.updateMany({ where: { id, leftOn: null }, data: { leftOn: leftOn.toUtcDate() } });
    return count === 1;
  }
  async listAmapManagers(amapId: string) {
    const rows = await this.db.aMAPManager.findMany({ where: { amapId }, include: { person: true }, orderBy: { person: { name: 'asc' } } });
    return rows.map((r) => r.person);
  }
  // US8: the address of a co-producer, to tell them the composition of their basket.
  async coProducerEmail(coProducerId: string) {
    return (await this.db.coProducer.findUnique({ where: { id: coProducerId }, include: { person: true } }))?.person.email;
  }
  async addFarmRole(r: FarmRole) {
    return roleNameFree(() => this.db.farmRole.create({ data: r }));
  }
  async updateFarmRole(r: FarmRole) {
    return roleNameFree(() => this.db.farmRole.update({ where: { id: r.id }, data: { name: r.name, permissions: r.permissions } }));
  }
  async deleteFarmRole(id: string) {
    await this.db.farmRole.deleteMany({ where: { id } });
  }
  async deleteFarmMember(id: string) {
    await this.db.farmMember.deleteMany({ where: { id } }); // its links to FarmRoles go with it (implicit join table)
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
  async addFarmMember(m: FarmMember) {
    try {
      const saved = await this.db.farmMember.create({
        data: { id: m.id, personId: m.personId, producerId: m.producerId, roles: { connect: m.roleIds.map((id) => ({ id })) } },
        include: { roles: true },
      });
      return toMember(saved);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new DomainError(409, 'ALREADY_FARM_MEMBER', 'this person already works in this farm');
      }
      throw e;
    }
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
  async deleteSessionsOf(personId: string) {
    await this.db.session.deleteMany({ where: { personId } });
  }
  async setPasswordHash(personId: string, passwordHash: string) {
    await this.db.person.update({ where: { id: personId }, data: { passwordHash } });
  }
  async savePasswordResetToken(t: PasswordResetToken) {
    await this.db.passwordResetToken.create({ data: t });
  }
  async findPasswordResetToken(id: string) {
    return (await this.db.passwordResetToken.findUnique({ where: { id } })) ?? undefined;
  }
  async usePasswordResetToken(id: string, at: Date) {
    const { count } = await this.db.passwordResetToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: at } });
    return count === 1;
  }
  async endPasswordResetTokensOf(personId: string, at: Date) {
    await this.db.passwordResetToken.updateMany({ where: { personId, usedAt: null }, data: { usedAt: at } });
  }
}

// A farm cannot have two FarmRoles with the same name (unique index).
async function roleNameFree(write: () => Promise<FarmRole>): Promise<FarmRole> {
  try {
    return await write();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new DomainError(409, 'ROLE_NAME_TAKEN', 'this farm already has a role with this name');
    }
    // deleted by someone else at the same moment
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw new DomainError(404, 'NOT_FOUND', 'FarmRole not found');
    throw e;
  }
}

const toCoProducer = (r: { id: string; personId: string; amapId: string; joinedOn: Date; leftOn: Date | null }): CoProducer => ({
  id: r.id,
  personId: r.personId,
  amapId: r.amapId,
  joinedOn: CalendarDate.fromUtcDate(r.joinedOn),
  leftOn: r.leftOn ? CalendarDate.fromUtcDate(r.leftOn) : null,
});

const toMember = (row: { id: string; personId: string; producerId: string; roles: { id: string }[] }): FarmMember => ({
  id: row.id,
  personId: row.personId,
  producerId: row.producerId,
  roleIds: row.roles.map((r) => r.id),
});
