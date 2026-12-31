import { randomUUID } from 'node:crypto';
import { type AccessRepository, type AccessService, FARM_MANAGEMENT_ROLE, FARM_PERMISSIONS, type FarmMember, type FarmPermission, type FarmRole } from './access.js';
import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import type { SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { DomainError } from './types.js';

// Task T7, AC10 to AC12 and AC15 to AC17 (FR-06; domain model D6, professor 02/12): who manages an AMAP and who works
// in a farm, with which FarmRoles. The access rules (src/access/policy.ts) say who may call each method:
// - the FAIR administrator names the first manager of an AMAP (AC10) and the first person of a farm (AC11);
// - a manager of an AMAP names other managers of it (AC12);
// - the official manager (the first one, named by FAIR) removes any other manager, whoever named them (T7 review);
// - a farm's person with the MEMBERS permission adds people to the farm (AC12), sees them and their roles (AC15),
//   defines the farm's roles (AC16), and changes or removes its people (AC17).
// A person named by email who has no account gets one, with a link to choose the password (AccessService).
// Rule (AC17, TP1 NFR-04): the farm always keeps at least one person with the MEMBERS permission, so it is never left
// without someone who can manage its people.

export interface PersonRef {
  id: string;
  name: string;
  email: string;
}
export interface FarmPersonView {
  id: string; // the FarmMember
  person: PersonRef;
  roles: { id: string; name: string }[];
  permissions: FarmPermission[];
}
export type FarmRoleView = FarmRole & { people: number };

const MAX_ROLE_NAME = 60;
const ref = (p: { id: string; name: string; email: string }): PersonRef => ({ id: p.id, name: p.name, email: p.email });
const lastMembersPerson = () =>
  new DomainError(409, 'LAST_MEMBERS_PERSON', 'the farm must keep at least one person with the members permission');

export class PeopleService {
  constructor(
    private readonly repo: AccessRepository,
    private readonly access: AccessService,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
  ) {}

  // ---- AMAP managers (AC10, AC12) ----

  // `actorId`: who is asking, to say which managers they may remove.
  async managersOf(amapId: string, actorId?: string): Promise<(PersonRef & { official: boolean; canRemove: boolean })[]> {
    await this.requireAmap(amapId);
    const links = new Map((await this.repo.listAmapManagerLinks(amapId)).map((l) => [l.personId, l]));
    const actorIsOfficial = !!(actorId && links.get(actorId)?.official);
    return (await this.repo.listAmapManagers(amapId)).map((p) => ({
      ...ref(p),
      official: links.get(p.id)?.official ?? false,
      canRemove: actorIsOfficial && p.id !== actorId,
    }));
  }

  async removeManager(amapId: string, personId: string, actorId: string): Promise<void> {
    await this.requireAmap(amapId);
    const links = await this.repo.listAmapManagerLinks(amapId);
    if (!links.find((l) => l.personId === actorId)?.official) {
      throw new DomainError(403, 'NOT_OFFICIAL_MANAGER', 'only the official manager can remove managers');
    }
    if (!links.some((l) => l.personId === personId)) throw notFound('AMAPManager');
    if (personId === actorId) {
      throw new DomainError(403, 'OFFICIAL_MANAGER_STAYS', 'the official manager cannot remove themselves');
    }
    await this.repo.removeAmapManager(personId, amapId);
  }

  // Names a manager of the AMAP by email (the first one by FAIR, AC10; another one by a manager, AC12).
  async addManager(amapId: string, input: { name?: unknown; email?: unknown }, actor: { personId: string; fairAdministrator: boolean }) {
    const amap = await this.requireAmap(amapId);
    const { person, invited, sendInvitation } = await this.access.personToName(input, {
      pt: `gestor(a) da ${amap.name}`,
      en: `manager of ${amap.name}`,
    });
    const links = await this.repo.listAmapManagerLinks(amapId);
    // the first manager FAIR names becomes the official one (also one who already manages an AMAP without it)
    const official = actor.fairAdministrator && !links.some((l) => l.official);
    if (links.some((l) => l.personId === person.id)) {
      if (!official) throw new DomainError(409, 'ALREADY_MANAGER', 'this person already manages this AMAP');
      await this.repo.setOfficialManager(person.id, amapId);
    } else {
      await this.repo.addAmapManager(person.id, amapId, { addedById: actor.personId, official });
    }
    await sendInvitation();
    return { person: ref(person), invited };
  }

  // ---- A farm's people (AC11, AC12, AC15, AC17) ----

  async peopleOf(producerId: string): Promise<FarmPersonView[]> {
    await this.requireProducer(producerId);
    const [members, roles] = await Promise.all([this.repo.listFarmMembers(producerId), this.repo.listFarmRoles(producerId)]);
    const views = await Promise.all(members.map((m) => this.personView(m, roles)));
    return views.sort((a, b) => a.person.name.localeCompare(b.person.name));
  }

  // Adds a person to the farm by email. Without roleIds the person gets the farm's management role "Gestão" (every
  // permission): that is how FAIR names the farm's first person (AC11, T6 assumption A3). A farm's person with
  // MEMBERS chooses the roles (AC12).
  async addPerson(producerId: string, input: { name?: unknown; email?: unknown; roleIds?: unknown }) {
    const farm = await this.requireProducer(producerId);
    const roleIds =
      input.roleIds === undefined ? [(await this.access.farmManagementRole(producerId)).id] : await this.checkRoles(producerId, input.roleIds);
    const { person, invited, sendInvitation } = await this.access.personToName(input, {
      pt: `pessoa da quinta ${farm.name}`,
      en: `a person of the farm ${farm.name}`,
    });
    // create only: a second request for the same person at the same moment gets 409, it does not replace the roles
    const member = await this.repo.addFarmMember({ id: randomUUID(), personId: person.id, producerId, roleIds });
    await sendInvitation();
    return { ...(await this.personView(member, await this.repo.listFarmRoles(producerId))), invited };
  }

  // AC17: changes the roles of one of the farm's people.
  async changePerson(producerId: string, memberId: string, input: { roleIds?: unknown }): Promise<FarmPersonView> {
    const member = await this.requireMember(producerId, memberId);
    const roleIds = await this.checkRoles(producerId, input.roleIds);
    await this.keepMembersPermission(producerId, (m) => (m.id === memberId ? { ...m, roleIds } : m));
    const saved = await this.repo.saveFarmMember({ ...member, roleIds });
    return this.personView(saved, await this.repo.listFarmRoles(producerId));
  }

  // AC17: removes a person from the farm (their account stays; they may work in other farms or AMAPs).
  async removePerson(producerId: string, memberId: string): Promise<void> {
    await this.requireMember(producerId, memberId);
    await this.keepMembersPermission(producerId, (m) => (m.id === memberId ? undefined : m));
    await this.repo.deleteFarmMember(memberId);
  }

  // ---- A farm's roles (AC15, AC16) ----

  async rolesOf(producerId: string): Promise<FarmRoleView[]> {
    await this.requireProducer(producerId);
    const [roles, members] = await Promise.all([this.repo.listFarmRoles(producerId), this.repo.listFarmMembers(producerId)]);
    return roles.map((r) => ({ ...r, people: members.filter((m) => m.roleIds.includes(r.id)).length }));
  }

  // AC16: a new role of the farm, with a name and the permissions it gives.
  async createRole(producerId: string, input: { name?: unknown; permissions?: unknown }): Promise<FarmRoleView> {
    await this.requireProducer(producerId);
    const checked = checkRole(input);
    await this.requireFreeRoleName(producerId, checked.name);
    const role = await this.repo.addFarmRole({ id: randomUUID(), producerId, ...checked });
    return { ...role, people: 0 };
  }

  // AC16: changes a role's name or permissions. A role people have may change too, as long as the farm keeps someone
  // with MEMBERS.
  async changeRole(producerId: string, roleId: string, input: { name?: unknown; permissions?: unknown }): Promise<FarmRoleView> {
    await this.requireChangeableRole(producerId, roleId);
    const changed = { id: roleId, producerId, ...checkRole(input) };
    await this.requireFreeRoleName(producerId, changed.name, roleId);
    await this.keepMembersPermission(producerId, (m) => m, (r) => (r.id === roleId ? changed : r));
    const role = await this.repo.updateFarmRole(changed);
    const members = await this.repo.listFarmMembers(producerId);
    return { ...role, people: members.filter((m) => m.roleIds.includes(roleId)).length };
  }

  // AC16: deletes a role that no one has.
  async deleteRole(producerId: string, roleId: string): Promise<void> {
    await this.requireChangeableRole(producerId, roleId);
    if ((await this.repo.listFarmMembers(producerId)).some((m) => m.roleIds.includes(roleId))) {
      throw new DomainError(409, 'ROLE_IN_USE', 'someone has this role: change their roles first');
    }
    await this.repo.deleteFarmRole(roleId);
  }

  // ---- helpers ----

  private async personView(m: FarmMember, roles: FarmRole[]): Promise<FarmPersonView> {
    const person = await this.access.findPerson(m.personId);
    const own = roles.filter((r) => m.roleIds.includes(r.id));
    return {
      id: m.id,
      person: person ? ref(person) : { id: m.personId, name: '', email: '' },
      roles: own.map((r) => ({ id: r.id, name: r.name })),
      permissions: FARM_PERMISSIONS.filter((p) => own.some((r) => r.permissions.includes(p))),
    };
  }

  // A farm's role names differ in more than capitals ("Entregador" and "entregador" are the same), like farm names.
  private async requireFreeRoleName(producerId: string, name: string, exceptId?: string): Promise<void> {
    const same = (r: FarmRole) => r.name.toLocaleLowerCase('pt') === name.toLocaleLowerCase('pt');
    if ((await this.repo.listFarmRoles(producerId)).some((r) => r.id !== exceptId && same(r))) {
      throw new DomainError(409, 'ROLE_NAME_TAKEN', 'this farm already has a role with this name');
    }
  }

  // The roles must be a non-empty list of this farm's FarmRoles (no repeats).
  private async checkRoles(producerId: string, roleIds: unknown): Promise<string[]> {
    const roles = await this.repo.listFarmRoles(producerId);
    if (
      !Array.isArray(roleIds) ||
      roleIds.length === 0 ||
      new Set(roleIds).size !== roleIds.length ||
      roleIds.some((id) => !roles.some((r) => r.id === id))
    ) {
      throw invalid('INVALID_ROLES', 'roles must be a list of FarmRoles of this farm');
    }
    return roleIds as string[];
  }

  // AC17: refuses a change after which no one in the farm would have the MEMBERS permission.
  private async keepMembersPermission(
    producerId: string,
    member: (m: FarmMember) => FarmMember | undefined,
    role: (r: FarmRole) => FarmRole = (r) => r,
  ): Promise<void> {
    const [members, roles] = await Promise.all([this.repo.listFarmMembers(producerId), this.repo.listFarmRoles(producerId)]);
    const after = roles.map(role);
    const someoneKeepsIt = members
      .map(member)
      .some((m) => m && after.some((r) => m.roleIds.includes(r.id) && r.permissions.includes('MEMBERS')));
    if (!someoneKeepsIt) throw lastMembersPerson();
  }

  private async requireAmap(id: string) {
    const amap = await this.periods.findAmap(id);
    if (!amap) throw notFound('AMAP');
    return amap;
  }

  private async requireProducer(id: string) {
    const producer = await this.catalogue.findProducer(id);
    if (!producer) throw notFound('Producer');
    return producer;
  }

  private async requireMember(producerId: string, memberId: string): Promise<FarmMember> {
    await this.requireProducer(producerId);
    const member = (await this.repo.listFarmMembers(producerId)).find((m) => m.id === memberId);
    if (!member) throw notFound('FarmMember');
    return member;
  }

  // The management role "Gestão" (every permission) is fixed, provisional (code review): FAIR names a farm's people
  // with it (AC11), so renaming or weakening it would change what FAIR gives.
  private async requireChangeableRole(producerId: string, roleId: string): Promise<FarmRole> {
    await this.requireProducer(producerId);
    const role = (await this.repo.listFarmRoles(producerId)).find((r) => r.id === roleId);
    if (!role) throw notFound('FarmRole');
    if (role.name === FARM_MANAGEMENT_ROLE) {
      throw new DomainError(409, 'MANAGEMENT_ROLE_FIXED', `the role ${FARM_MANAGEMENT_ROLE} has every permission and cannot be changed or deleted`);
    }
    return role;
  }
}

// A role's name (1 to 60 characters) and its permissions (a non-empty set of FARM_PERMISSIONS).
function checkRole(input: { name?: unknown; permissions?: unknown }): { name: string; permissions: FarmPermission[] } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > MAX_ROLE_NAME) throw invalid('INVALID_FIELD', `name is required, with at most ${MAX_ROLE_NAME} characters`);
  // the management role's name is kept for it (farmManagementRole finds it by name)
  if (name.toLocaleLowerCase('pt') === FARM_MANAGEMENT_ROLE.toLocaleLowerCase('pt')) {
    throw new DomainError(409, 'ROLE_NAME_TAKEN', `${FARM_MANAGEMENT_ROLE} is the name of the farm's management role`);
  }
  const permissions = input.permissions;
  if (
    !Array.isArray(permissions) ||
    permissions.length === 0 ||
    permissions.some((p) => !FARM_PERMISSIONS.includes(p as FarmPermission))
  ) {
    throw invalid('INVALID_PERMISSIONS', `permissions must be a non-empty list of ${FARM_PERMISSIONS.join(', ')}`);
  }
  return { name, permissions: FARM_PERMISSIONS.filter((p) => permissions.includes(p)) };
}
