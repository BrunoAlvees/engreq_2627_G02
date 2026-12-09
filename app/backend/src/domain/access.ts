import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import type { SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { DomainError } from './types.js';

// Task T6: authentication and roles (Bruno, 09/12; the task was João's, he was told). Names follow the domain model
// (docs/tp2/diagrams/domainModel): a Person acts as FAIRAdministrator, AMAPManager (manages one AMAP), CoProducer
// (member of one AMAP) or FarmMember (works in one Producer, with FarmRoles defined by that farm). TP1 NFR-04:
// access requires authentication and each role only does what it needs.

// What a FarmRole can allow. Each farm groups these into its own FarmRoles (domain model D6). Decided by Bruno on
// 09/12: the farm's first person gets the role "Gestão" with all of them and can then create other people of the farm
// with the roles the farm defines (domain model open question 3).
export const FARM_PERMISSIONS = ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'] as const;
export type FarmPermission = (typeof FARM_PERMISSIONS)[number];
export const FARM_MANAGEMENT_ROLE = 'Gestão';

export interface Person {
  id: string;
  name: string;
  email: string; // login, lower case, unique
  passwordHash: string; // scrypt, never sent by the API
}

export interface FarmRole {
  id: string;
  producerId: string;
  name: string;
  permissions: FarmPermission[];
}

export interface FarmMember {
  id: string;
  personId: string;
  producerId: string;
  roleIds: string[];
}

export interface Session {
  id: string; // SHA-256 of the token kept in the cookie: a stolen database does not give working sessions
  personId: string;
  expiresAt: Date;
}

// The roles one Person has, as stored.
export interface PersonRoles {
  fairAdministrator: boolean;
  managedAmapIds: string[];
  coProducerAmapIds: string[];
  farms: { producerId: string; roles: FarmRole[] }[];
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface AccessRepository {
  addPerson(p: Person): Promise<Person>; // fails with EMAIL_TAKEN (409) when the email exists
  findPerson(id: string): Promise<Person | undefined>;
  findPersonByEmail(email: string): Promise<Person | undefined>;
  rolesOf(personId: string): Promise<PersonRoles>;
  setFairAdministrator(personId: string): Promise<void>;
  addAmapManager(personId: string, amapId: string): Promise<void>; // idempotent
  addCoProducer(personId: string, amapId: string): Promise<void>; // idempotent
  addFarmRole(r: FarmRole): Promise<FarmRole>;
  listFarmRoles(producerId: string): Promise<FarmRole[]>;
  saveFarmMember(m: FarmMember): Promise<FarmMember>; // creates, or replaces the roles of the same person and farm
  listFarmMembers(producerId: string): Promise<FarmMember[]>;
  saveSession(s: Session): Promise<void>;
  findSession(id: string): Promise<Session | undefined>;
  deleteSession(id: string): Promise<void>;
}

// Who is calling, as the authorisation rules see it (src/access/policy.ts).
export interface Actor {
  personId: string;
  fairAdministrator: boolean;
  managedAmapIds: string[];
  coProducerAmapIds: string[];
  farms: { producerId: string; permissions: FarmPermission[] }[];
}

// What GET /api/me returns: the person and their roles, with names for the screens.
export interface Me {
  person: { id: string; name: string; email: string };
  fairAdministrator: boolean;
  managedAmaps: { id: string; name: string }[];
  coProducerOf: { id: string; name: string }[];
  farms: { producer: { id: string; name: string }; roles: string[]; permissions: FarmPermission[] }[];
}

// Authentication port used by app.ts: who owns this session token (undefined when none or expired).
export interface Authenticator {
  actorFor(token: string | undefined): Promise<Actor | undefined>;
}

const SESSION_DAYS = 7;
const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

// Compared against when the email does not exist, so both failures take the same time.
const NO_PERSON_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

// A password for a new account, shown once by the account script (the repository is public: no passwords in it).
export const newPassword = () => randomBytes(12).toString('base64url');

const unauthenticated = (message: string) => new DomainError(401, 'UNAUTHENTICATED', message);

export class AccessService implements Authenticator {
  constructor(
    private readonly repo: AccessRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
  ) {}

  // Login: a new session token for the cookie. The same answer for an unknown email and a wrong password.
  async login(input: { email?: unknown; password?: unknown }): Promise<{ token: string; expiresAt: Date; me: Me }> {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    const person = email ? await this.repo.findPersonByEmail(email) : undefined;
    const ok = await passwordMatches(password, person?.passwordHash ?? NO_PERSON_HASH);
    if (!person || !ok) throw new DomainError(401, 'INVALID_CREDENTIALS', 'Wrong email or password');
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.repo.saveSession({ id: hashToken(token), personId: person.id, expiresAt });
    return { token, expiresAt, me: await this.me(person.id) };
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.repo.deleteSession(hashToken(token));
  }

  async actorFor(token: string | undefined): Promise<Actor | undefined> {
    const personId = await this.personFor(token);
    if (!personId) return undefined;
    const roles = await this.repo.rolesOf(personId);
    return {
      personId,
      fairAdministrator: roles.fairAdministrator,
      managedAmapIds: roles.managedAmapIds,
      coProducerAmapIds: roles.coProducerAmapIds,
      farms: roles.farms.map((f) => ({ producerId: f.producerId, permissions: permissionsOf(f.roles) })),
    };
  }

  async meFor(token: string | undefined): Promise<Me> {
    const personId = await this.personFor(token);
    if (!personId) throw unauthenticated('Not signed in');
    return this.me(personId);
  }

  // ---- Accounts (the account script now; FarmMember management on the screen next) ----

  async createPerson(input: { name: string; email: string; password: string }): Promise<Person> {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name) throw invalid('INVALID_FIELD', 'name is required');
    if (!EMAIL_SHAPE.test(email) || email.length > 254) throw invalid('INVALID_EMAIL', 'email must be an email address');
    if (input.password.length < 8) throw invalid('WEAK_PASSWORD', 'password must have at least 8 characters');
    return this.repo.addPerson({ id: randomUUID(), name, email, passwordHash: await hashPassword(input.password) });
  }

  findPersonByEmail(email: string) {
    return this.repo.findPersonByEmail(email.trim().toLowerCase());
  }

  async makeFairAdministrator(personId: string) {
    await this.requirePerson(personId);
    await this.repo.setFairAdministrator(personId);
  }

  async makeAmapManager(personId: string, amapId: string) {
    await this.requirePerson(personId);
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    await this.repo.addAmapManager(personId, amapId);
  }

  async makeCoProducer(personId: string, amapId: string) {
    await this.requirePerson(personId);
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    await this.repo.addCoProducer(personId, amapId);
  }

  // The farm's management role, with every permission, created the first time (decision of 09/12).
  async farmManagementRole(producerId: string): Promise<FarmRole> {
    if (!(await this.catalogue.findProducer(producerId))) throw notFound('Producer');
    const existing = (await this.repo.listFarmRoles(producerId)).find((r) => r.name === FARM_MANAGEMENT_ROLE);
    return (
      existing ??
      this.repo.addFarmRole({ id: randomUUID(), producerId, name: FARM_MANAGEMENT_ROLE, permissions: [...FARM_PERMISSIONS] })
    );
  }

  // Makes the person a FarmMember of the farm with these roles (replacing the roles they had there).
  async makeFarmMember(personId: string, producerId: string, roleIds: string[]): Promise<FarmMember> {
    await this.requirePerson(personId);
    const roles = await this.repo.listFarmRoles(producerId);
    if (roleIds.length === 0 || roleIds.some((id) => !roles.some((r) => r.id === id))) {
      throw invalid('INVALID_ROLES', 'roles must be FarmRoles of this farm');
    }
    const current = (await this.repo.listFarmMembers(producerId)).find((m) => m.personId === personId);
    return this.repo.saveFarmMember({ id: current?.id ?? randomUUID(), personId, producerId, roleIds });
  }

  private async personFor(token: string | undefined): Promise<string | undefined> {
    if (!token) return undefined;
    const id = hashToken(token);
    const session = await this.repo.findSession(id);
    if (!session) return undefined;
    if (session.expiresAt.getTime() <= Date.now()) {
      await this.repo.deleteSession(id);
      return undefined;
    }
    return session.personId;
  }

  private async requirePerson(id: string): Promise<Person> {
    const person = await this.repo.findPerson(id);
    if (!person) throw notFound('Person');
    return person;
  }

  private async me(personId: string): Promise<Me> {
    const person = await this.requirePerson(personId);
    const roles = await this.repo.rolesOf(personId);
    const amap = async (id: string) => ({ id, name: (await this.periods.findAmap(id))?.name ?? '' });
    return {
      person: { id: person.id, name: person.name, email: person.email },
      fairAdministrator: roles.fairAdministrator,
      managedAmaps: await Promise.all(roles.managedAmapIds.map(amap)),
      coProducerOf: await Promise.all(roles.coProducerAmapIds.map(amap)),
      farms: await Promise.all(
        roles.farms.map(async (f) => ({
          producer: { id: f.producerId, name: (await this.catalogue.findProducer(f.producerId))?.name ?? '' },
          roles: f.roles.map((r) => r.name),
          permissions: permissionsOf(f.roles),
        })),
      ),
    };
  }
}

const permissionsOf = (roles: FarmRole[]): FarmPermission[] =>
  FARM_PERMISSIONS.filter((p) => roles.some((r) => r.permissions.includes(p)));
