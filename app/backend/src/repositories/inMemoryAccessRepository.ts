import type { AccessRepository, FarmMember, FarmRole, Person, PersonRoles, Session } from '../domain/access.js';
import { DomainError } from '../domain/types.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryAccessRepository implements AccessRepository {
  private people: Person[] = [];
  private admins = new Set<string>();
  private managers: { personId: string; amapId: string }[] = [];
  private coProducers: { personId: string; amapId: string }[] = [];
  private roles: FarmRole[] = [];
  private members: FarmMember[] = [];
  private sessions = new Map<string, Session>();

  async addPerson(p: Person) {
    if (this.people.some((x) => x.email === p.email)) throw new DomainError(409, 'EMAIL_TAKEN', 'email already in use');
    this.people.push({ ...p });
    return { ...p };
  }
  async findPerson(id: string) {
    const p = this.people.find((x) => x.id === id);
    return p && { ...p };
  }
  async findPersonByEmail(email: string) {
    const p = this.people.find((x) => x.email === email);
    return p && { ...p };
  }
  async rolesOf(personId: string): Promise<PersonRoles> {
    return {
      fairAdministrator: this.admins.has(personId),
      managedAmapIds: this.managers.filter((m) => m.personId === personId).map((m) => m.amapId),
      coProducerAmapIds: this.coProducers.filter((c) => c.personId === personId).map((c) => c.amapId),
      farms: this.members
        .filter((m) => m.personId === personId)
        .map((m) => ({
          producerId: m.producerId,
          roles: this.roles.filter((r) => m.roleIds.includes(r.id)).map((r) => ({ ...r, permissions: [...r.permissions] })),
        })),
    };
  }
  async setFairAdministrator(personId: string) {
    this.admins.add(personId);
  }
  async addAmapManager(personId: string, amapId: string) {
    if (!this.managers.some((m) => m.personId === personId && m.amapId === amapId)) this.managers.push({ personId, amapId });
  }
  async addCoProducer(personId: string, amapId: string) {
    if (!this.coProducers.some((c) => c.personId === personId && c.amapId === amapId)) {
      this.coProducers.push({ personId, amapId });
    }
  }
  // US4: the CoProducer (membership of one AMAP) a person is, with the person's name. In memory its id is derived.
  async findCoProducer(personId: string, amapId: string) {
    if (!this.coProducers.some((c) => c.personId === personId && c.amapId === amapId)) return undefined;
    const person = this.people.find((p) => p.id === personId);
    return { id: `${personId}@${amapId}`, name: person?.name ?? '' };
  }
  // US8: the address of a co-producer (the in-memory id is personId@amapId, see findCoProducer).
  async coProducerEmail(coProducerId: string) {
    const c = this.coProducers.find((x) => `${x.personId}@${x.amapId}` === coProducerId);
    return c && this.people.find((p) => p.id === c.personId)?.email;
  }
  async addFarmRole(r: FarmRole) {
    this.roles.push({ ...r, permissions: [...r.permissions] });
    return { ...r, permissions: [...r.permissions] };
  }
  async listFarmRoles(producerId: string) {
    return this.roles
      .filter((r) => r.producerId === producerId)
      .map((r) => ({ ...r, permissions: [...r.permissions] }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async saveFarmMember(m: FarmMember) {
    const i = this.members.findIndex((x) => x.personId === m.personId && x.producerId === m.producerId);
    const copy = { ...m, roleIds: [...m.roleIds] };
    if (i >= 0) this.members[i] = copy;
    else this.members.push(copy);
    return { ...copy, roleIds: [...copy.roleIds] };
  }
  async listFarmMembers(producerId: string) {
    return this.members.filter((m) => m.producerId === producerId).map((m) => ({ ...m, roleIds: [...m.roleIds] }));
  }
  async saveSession(s: Session) {
    this.sessions.set(s.id, { ...s });
  }
  async findSession(id: string) {
    const s = this.sessions.get(id);
    return s && { ...s };
  }
  async deleteSession(id: string) {
    this.sessions.delete(id);
  }
}
