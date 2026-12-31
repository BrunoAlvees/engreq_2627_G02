import type { AccessRepository, AmapManagerLink, CoProducer, FarmMember, FarmRole, PasswordResetToken, Person, PersonRoles, Session } from '../domain/access.js';
import type { CalendarDate } from '../domain/calendarDate.js';
import { DomainError } from '../domain/types.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryAccessRepository implements AccessRepository {
  private people: Person[] = [];
  private admins = new Set<string>();
  private managers: ({ personId: string; amapId: string } & AmapManagerLink)[] = [];
  private coProducers: CoProducer[] = [];
  private resetTokens = new Map<string, PasswordResetToken>();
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
      coProducerAmapIds: this.coProducers.filter((c) => c.personId === personId && !c.leftOn).map((c) => c.amapId),
      formerCoProducerAmapIds: this.coProducers.filter((c) => c.personId === personId && c.leftOn).map((c) => c.amapId),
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
  async addAmapManager(personId: string, amapId: string, link: AmapManagerLink = { addedById: null, official: false }) {
    if (!this.managers.some((m) => m.personId === personId && m.amapId === amapId)) this.managers.push({ personId, amapId, ...link });
  }
  async listAmapManagerLinks(amapId: string) {
    return this.managers.filter((m) => m.amapId === amapId).map(({ personId, addedById, official }) => ({ personId, addedById, official }));
  }
  async setOfficialManager(personId: string, amapId: string) {
    for (const m of this.managers) if (m.personId === personId && m.amapId === amapId) m.official = true;
  }
  async removeAmapManager(personId: string, amapId: string) {
    this.managers = this.managers.filter((m) => !(m.personId === personId && m.amapId === amapId));
  }
  async addCoProducer(personId: string, amapId: string, joinedOn: CalendarDate) {
    const current = this.coProducers.find((c) => c.personId === personId && c.amapId === amapId);
    if (!current) this.coProducers.push({ id: `${personId}@${amapId}`, personId, amapId, joinedOn, leftOn: null });
    else if (current.leftOn) Object.assign(current, { joinedOn, leftOn: null });
  }
  // US4: the CoProducer (membership of one AMAP) a person is, with the person's name. In memory its id is derived.
  // T7: a co-producer who left is no longer one.
  async findCoProducer(personId: string, amapId: string) {
    const c = this.coProducers.find((x) => x.personId === personId && x.amapId === amapId && !x.leftOn);
    if (!c) return undefined;
    const person = this.people.find((p) => p.id === personId);
    return { id: c.id, name: person?.name ?? '' };
  }
  // T7 review: also a co-producer who left, to see and pay what they subscribed.
  async findMembership(personId: string, amapId: string) {
    const c = this.coProducers.find((x) => x.personId === personId && x.amapId === amapId);
    if (!c) return undefined;
    return { id: c.id, name: this.people.find((p) => p.id === personId)?.name ?? '', left: c.leftOn !== null };
  }
  async listCoProducers(amapId: string) {
    return this.coProducers
      .filter((c) => c.amapId === amapId)
      .map((c) => {
        const p = this.people.find((x) => x.id === c.personId);
        return { ...c, name: p?.name ?? '', email: p?.email ?? '' };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async findCoProducerById(id: string) {
    const c = this.coProducers.find((x) => x.id === id);
    return c && { ...c };
  }
  async setCoProducerLeftOn(id: string, leftOn: CalendarDate) {
    const c = this.coProducers.find((x) => x.id === id);
    if (!c || c.leftOn) return false;
    c.leftOn = leftOn;
    return true;
  }
  async listAmapManagers(amapId: string) {
    return this.managers
      .filter((m) => m.amapId === amapId)
      .map((m) => this.people.find((p) => p.id === m.personId))
      .filter((p): p is Person => p !== undefined)
      .map((p) => ({ ...p }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async updateFarmRole(r: FarmRole) {
    if (this.roles.some((x) => x.id !== r.id && x.producerId === r.producerId && x.name === r.name)) throw roleNameTaken();
    const i = this.roles.findIndex((x) => x.id === r.id);
    if (i < 0) throw new DomainError(404, 'NOT_FOUND', 'FarmRole not found');
    this.roles[i] = { ...r, permissions: [...r.permissions] };
    return { ...r, permissions: [...r.permissions] };
  }
  async deleteFarmRole(id: string) {
    this.roles = this.roles.filter((r) => r.id !== id);
  }
  async deleteFarmMember(id: string) {
    this.members = this.members.filter((m) => m.id !== id);
  }
  // US8: the address of a co-producer (the in-memory id is personId@amapId, see findCoProducer).
  async coProducerEmail(coProducerId: string) {
    const c = this.coProducers.find((x) => `${x.personId}@${x.amapId}` === coProducerId);
    return c && this.people.find((p) => p.id === c.personId)?.email;
  }
  async addFarmRole(r: FarmRole) {
    if (this.roles.some((x) => x.producerId === r.producerId && x.name === r.name)) throw roleNameTaken();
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
  async addFarmMember(m: FarmMember) {
    if (this.members.some((x) => x.personId === m.personId && x.producerId === m.producerId)) {
      throw new DomainError(409, 'ALREADY_FARM_MEMBER', 'this person already works in this farm');
    }
    return this.saveFarmMember(m);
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
  async deleteSessionsOf(personId: string) {
    for (const [id, s] of this.sessions) if (s.personId === personId) this.sessions.delete(id);
  }
  async setPasswordHash(personId: string, passwordHash: string) {
    const p = this.people.find((x) => x.id === personId);
    if (p) p.passwordHash = passwordHash;
  }
  async savePasswordResetToken(t: PasswordResetToken) {
    this.resetTokens.set(t.id, { ...t });
  }
  async findPasswordResetToken(id: string) {
    const t = this.resetTokens.get(id);
    return t && { ...t };
  }
  async usePasswordResetToken(id: string, at: Date) {
    const t = this.resetTokens.get(id);
    if (!t || t.usedAt) return false;
    t.usedAt = at;
    return true;
  }
  async endPasswordResetTokensOf(personId: string, at: Date) {
    for (const t of this.resetTokens.values()) if (t.personId === personId && !t.usedAt) t.usedAt = at;
  }
}

const roleNameTaken = () => new DomainError(409, 'ROLE_NAME_TAKEN', 'this farm already has a role with this name');
