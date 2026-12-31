import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { CalendarDate } from './calendarDate.js';
import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import type { EmailSender } from './notification.js';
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
  phone?: string | null; // T7 (FR-04, Q-T7-2 provisional): optional
}

// T7 (FR-03, FR-07, brief v2 US7): a person's membership of one AMAP as a co-producer. joinedOn: the day their
// JoiningRequest was approved; leftOn: the day the AMAP management recorded that they left (null while a member).
// A CoProducer who left keeps the record (history) but is no longer a co-producer of that AMAP.
export interface CoProducer {
  id: string;
  personId: string;
  amapId: string;
  joinedOn: CalendarDate;
  leftOn: CalendarDate | null;
}

// T7 (AC9): a link to set a new password, valid once and for a short time. id: SHA-256 of the token in the link.
export interface PasswordResetToken {
  id: string;
  personId: string;
  expiresAt: Date;
  usedAt: Date | null;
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
  formerCoProducerAmapIds: string[]; // left the AMAP: still sees and pays what they subscribed
  farms: { producerId: string; roles: FarmRole[] }[];
}

// T7 review: who added a manager (null: the account script) and whether they are the AMAP's official manager, the only
// one who can remove managers, and only those they added.
export interface AmapManagerLink {
  addedById: string | null;
  official: boolean;
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface AccessRepository {
  addPerson(p: Person): Promise<Person>; // fails with EMAIL_TAKEN (409) when the email exists
  findPerson(id: string): Promise<Person | undefined>;
  findPersonByEmail(email: string): Promise<Person | undefined>;
  rolesOf(personId: string): Promise<PersonRoles>;
  setFairAdministrator(personId: string): Promise<void>;
  // idempotent; `link` says who added this manager and whether they are the official one (the first, named by FAIR)
  addAmapManager(personId: string, amapId: string, link?: AmapManagerLink): Promise<void>;
  listAmapManagerLinks(amapId: string): Promise<(AmapManagerLink & { personId: string })[]>;
  setOfficialManager(personId: string, amapId: string): Promise<void>;
  removeAmapManager(personId: string, amapId: string): Promise<void>;
  // Idempotent for a current member; a person who left becomes a member again from joinedOn (T7).
  addCoProducer(personId: string, amapId: string, joinedOn: CalendarDate): Promise<void>;
  // T7: the co-producers of one AMAP (current and past), with the person's name and email, by name.
  listCoProducers(amapId: string): Promise<(CoProducer & { name: string; email: string })[]>;
  findCoProducerById(id: string): Promise<CoProducer | undefined>;
  // Records the leaving only if it was not recorded yet; false when another manager recorded it first.
  setCoProducerLeftOn(id: string, leftOn: CalendarDate): Promise<boolean>;
  listAmapManagers(amapId: string): Promise<Person[]>; // T7 (AC12): the people who manage the AMAP, by name
  addFarmRole(r: FarmRole): Promise<FarmRole>; // fails with ROLE_NAME_TAKEN (409) when the farm has that name
  listFarmRoles(producerId: string): Promise<FarmRole[]>;
  updateFarmRole(r: FarmRole): Promise<FarmRole>; // T7 (AC16); ROLE_NAME_TAKEN (409) as above
  deleteFarmRole(id: string): Promise<void>; // T7 (AC16)
  saveFarmMember(m: FarmMember): Promise<FarmMember>; // creates, or replaces the roles of the same person and farm
  addFarmMember(m: FarmMember): Promise<FarmMember>; // T7: create only; ALREADY_FARM_MEMBER (409) when they are one
  listFarmMembers(producerId: string): Promise<FarmMember[]>;
  deleteFarmMember(id: string): Promise<void>; // T7 (AC17)
  saveSession(s: Session): Promise<void>;
  findSession(id: string): Promise<Session | undefined>;
  deleteSession(id: string): Promise<void>;
  deleteSessionsOf(personId: string): Promise<void>; // T7: every open session of the person ends (AC9)
  setPasswordHash(personId: string, passwordHash: string): Promise<void>;
  savePasswordResetToken(t: PasswordResetToken): Promise<void>;
  findPasswordResetToken(id: string): Promise<PasswordResetToken | undefined>;
  // Marks the token used only if it was not used yet; false when someone used it first (the link works once).
  usePasswordResetToken(id: string, at: Date): Promise<boolean>;
  // After a new password is set, every other link of the person stops working too (code review).
  endPasswordResetTokensOf(personId: string, at: Date): Promise<void>;
}

// Who is calling, as the authorisation rules see it (src/access/policy.ts).
export interface Actor {
  personId: string;
  fairAdministrator: boolean;
  managedAmapIds: string[];
  coProducerAmapIds: string[];
  formerCoProducerAmapIds: string[]; // left the AMAP: still sees and pays what they subscribed
  farms: { producerId: string; permissions: FarmPermission[] }[];
}

// What GET /api/me returns: the person and their roles, with names for the screens.
export interface Me {
  person: { id: string; name: string; email: string };
  fairAdministrator: boolean;
  managedAmaps: { id: string; name: string }[];
  coProducerOf: { id: string; name: string }[];
  formerCoProducerOf: { id: string; name: string }[];
  farms: { producer: { id: string; name: string }; roles: string[]; permissions: FarmPermission[] }[];
}

// Authentication port used by app.ts: who owns this session token (undefined when none or expired).
export interface Authenticator {
  actorFor(token: string | undefined): Promise<Actor | undefined>;
}

const SESSION_DAYS = 7;
// T7 (Q-T7-7 provisional): a password link is valid for one hour.
const PASSWORD_LINK_MINUTES = 60;
// T7 (AC10, AC11, AC12; provisional): the link sent to a person named for an AMAP or a farm who has no account yet is
// valid for 7 days (they may not read the email at once).
const INVITATION_LINK_DAYS = 7;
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
const MIN_PASSWORD = 8;
const checkPassword = (password: unknown): string => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw invalid('WEAK_PASSWORD', `password must have at least ${MIN_PASSWORD} characters`);
  }
  return password;
};

// T7: how AccessService sends the password link (console in development, SMTP in production) and the address of the
// application the link points to. Optional: the account script and the tests of other stories do not need them.
export interface AccessOptions {
  email?: EmailSender;
  appUrl?: string;
  today?: () => CalendarDate;
}

const todayInLisbon = () =>
  CalendarDate.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date()), 'today');

export class AccessService implements Authenticator {
  constructor(
    private readonly repo: AccessRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
    private readonly options: AccessOptions = {},
  ) {}

  private today(): CalendarDate {
    return (this.options.today ?? todayInLisbon)();
  }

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
      formerCoProducerAmapIds: roles.formerCoProducerAmapIds,
      farms: roles.farms.map((f) => ({ producerId: f.producerId, permissions: permissionsOf(f.roles) })),
    };
  }

  async meFor(token: string | undefined): Promise<Me> {
    const personId = await this.personFor(token);
    if (!personId) throw unauthenticated('Not signed in');
    return this.me(personId);
  }

  // ---- Accounts (the account script now; FarmMember management on the screen next) ----

  async createPerson(input: { name: string; email: string; password: string; phone?: string | null }): Promise<Person> {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name || name.length > 200) throw invalid('INVALID_FIELD', 'name is required, with at most 200 characters');
    if (!EMAIL_SHAPE.test(email) || email.length > 254) throw invalid('INVALID_EMAIL', 'email must be an email address');
    const password = checkPassword(input.password);
    const phone = input.phone?.trim() || null;
    if (phone && !/^\+?[0-9 ]{6,20}$/.test(phone)) throw invalid('INVALID_PHONE', 'phone must be a phone number');
    return this.repo.addPerson({ id: randomUUID(), name, email, phone, passwordHash: await hashPassword(password) });
  }

  // T7, AC1 (FR-04, Q-T7-2 provisional): a visitor creates their own account with name, email and password (phone
  // optional) and is signed in. An email already used is refused (409 EMAIL_TAKEN). No email confirmation in Sprint 2
  // (Q-T7-3 provisional).
  async register(input: { name?: unknown; email?: unknown; password?: unknown; phone?: unknown }) {
    const text = (v: unknown, code: string, field: string) => {
      if (v === undefined || v === null) return '';
      if (typeof v !== 'string') throw invalid(code, `${field} must be text`);
      return v;
    };
    const password = checkPassword(input.password);
    await this.createPerson({
      name: text(input.name, 'INVALID_FIELD', 'name'),
      email: text(input.email, 'INVALID_EMAIL', 'email'),
      phone: text(input.phone, 'INVALID_PHONE', 'phone'),
      password,
    });
    return this.login({ email: input.email, password });
  }

  // T7, AC9 (Q-T7-7 provisional): sends a link to set a new password to the account's email. The caller gets the same
  // answer whether or not the email has an account, so the page cannot be used to find out who has one.
  async requestPasswordReset(input: { email?: unknown }): Promise<void> {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const person = email ? await this.repo.findPersonByEmail(email) : undefined;
    if (!person) return;
    const link = await this.passwordLink(person.id, PASSWORD_LINK_MINUTES);
    // Not awaited, and a failure is only logged: the answer must not depend on whether the email has an account
    // (neither in time nor in status; code review).
    this.options.email?.send({
      to: person.email,
      subject: 'FAIR-AMAP: nova palavra-passe / new password',
      text:
        `Olá ${person.name},\n\nPara escolher uma nova palavra-passe abra este link (válido durante ${PASSWORD_LINK_MINUTES} minutos, uma só vez):\n${link}\n\n` +
        `Hello ${person.name},\n\nTo choose a new password open this link (valid for ${PASSWORD_LINK_MINUTES} minutes, once):\n${link}\n\n` +
        'Se não pediu, ignore este email. / If you did not ask for it, ignore this email.',
      event: 'PASSWORD_LINK', // T8 (N10): stored, so the person sees it in their notifications
    }).catch((e: unknown) => console.error('Password link not sent:', e));
  }

  // T7, AC10 to AC12 (FR-06): the person named by email as a manager of an AMAP or a person of a farm. With an account,
  // that account; without one, a new account with the name given (required then) and a link by email to choose
  // its password (the same link as AC9, valid for INVITATION_LINK_DAYS). `invitedTo`: what the email says they
  // were named for ("gestor da AMAP Porto / manager of AMAP Porto"). The caller sends the email with
  // `sendInvitation` once the person is linked to the AMAP or farm (code review: no email for a naming that failed).
  async personToName(input: { name?: unknown; email?: unknown }, invitedTo: { pt: string; en: string }) {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (!EMAIL_SHAPE.test(email) || email.length > 254) throw invalid('INVALID_EMAIL', 'email must be an email address');
    const existing = await this.repo.findPersonByEmail(email);
    const nothingToSend = async () => {};
    if (existing) return { person: existing, invited: false, sendInvitation: nothingToSend };
    if (typeof input.name !== 'string' || !input.name.trim()) {
      throw invalid('NAME_REQUIRED', 'this email has no account yet: give the name of the person');
    }
    let person: Person;
    try {
      person = await this.createPerson({ name: input.name, email, password: newPassword() });
    } catch (e) {
      // created at the same moment by someone else: use that account
      const other = e instanceof DomainError && e.code === 'EMAIL_TAKEN' && (await this.repo.findPersonByEmail(email));
      if (other) return { person: other, invited: false, sendInvitation: nothingToSend };
      throw e;
    }
    const sendInvitation = async () => {
      const link = await this.passwordLink(person.id, INVITATION_LINK_DAYS * 24 * 60);
      this.options.email?.send({
        to: person.email,
        subject: 'FAIR-AMAP: a sua conta / your account',
        text:
          `Olá ${person.name},\n\nFoi nomeado(a) ${invitedTo.pt} na plataforma FAIR-AMAP. Para escolher a sua palavra-passe e entrar, abra este link (válido durante ${INVITATION_LINK_DAYS} dias, uma só vez):\n${link}\n\n` +
          `Hello ${person.name},\n\nYou were named ${invitedTo.en} on the FAIR-AMAP platform. To choose your password and sign in, open this link (valid for ${INVITATION_LINK_DAYS} days, once):\n${link}\n\n` +
          'Se o link deixar de funcionar, use "Esqueci-me da palavra-passe". / If the link no longer works, use "Forgot my password".',
        event: 'ACCOUNT_INVITATION', // T8: stored
      }).catch((e: unknown) => console.error('Invitation not sent:', e));
    };
    return { person, invited: true, sendInvitation };
  }

  // A link to set the password (AC9 and the invitations): only the SHA-256 of its token is stored.
  private async passwordLink(personId: string, minutes: number): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + minutes * 60 * 1000);
    await this.repo.savePasswordResetToken({ id: hashToken(token), personId, expiresAt, usedAt: null });
    return `${(this.options.appUrl ?? 'http://localhost:5173').replace(/\/$/, '')}/password-reset?token=${token}`;
  }

  // T7, AC9: sets the new password with the link's token. The link works once and expires; every open session of
  // the person ends (whoever had the old password is signed out).
  async resetPassword(input: { token?: unknown; password?: unknown }): Promise<void> {
    const token = typeof input.token === 'string' ? input.token : '';
    const password = checkPassword(input.password);
    const invalidLink = () => invalid('INVALID_RESET_LINK', 'this link is not valid: ask for a new one');
    const stored = token ? await this.repo.findPasswordResetToken(hashToken(token)) : undefined;
    if (!stored || stored.usedAt || stored.expiresAt.getTime() <= Date.now()) throw invalidLink();
    if (!(await this.repo.usePasswordResetToken(stored.id, new Date()))) throw invalidLink();
    await this.repo.setPasswordHash(stored.personId, await hashPassword(password));
    await this.repo.endPasswordResetTokensOf(stored.personId, new Date());
    await this.repo.deleteSessionsOf(stored.personId);
  }

  findPersonByEmail(email: string) {
    return this.repo.findPersonByEmail(email.trim().toLowerCase());
  }

  findPerson(id: string) {
    return this.repo.findPerson(id);
  }

  // The roles one person has now (a co-producer who left is no longer one).
  rolesOf(personId: string) {
    return this.repo.rolesOf(personId);
  }

  async makeFairAdministrator(personId: string) {
    await this.requirePerson(personId);
    await this.repo.setFairAdministrator(personId);
  }

  async makeAmapManager(personId: string, amapId: string) {
    await this.requirePerson(personId);
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    const official = !(await this.repo.listAmapManagerLinks(amapId)).some((m) => m.official);
    await this.repo.addAmapManager(personId, amapId, { addedById: null, official });
  }

  // joinedOn: today unless given (T7: the day the joining request is approved).
  async makeCoProducer(personId: string, amapId: string, joinedOn: CalendarDate = this.today()) {
    await this.requirePerson(personId);
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    await this.repo.addCoProducer(personId, amapId, joinedOn);
  }

  // T7 (AC7): the co-producers of an AMAP, current and past, for its managers.
  async coProducersOf(amapId: string) {
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    return this.repo.listCoProducers(amapId);
  }

  // T7, AC7 (FR-07, Q-T7-6 provisional): a manager records that a co-producer left the AMAP, with the date. From then on
  // the person is no longer a co-producer there and cannot subscribe (the access rules and US4 no longer see them).
  // Provisional: the date is not in the future (the leaving is recorded when it happens) and not before joining.
  // Withdrawal in the middle of a period with refunds stays in the backlog.
  async recordLeaving(amapId: string, coProducerId: string, input: { leftOn?: unknown }) {
    const coProducer = await this.repo.findCoProducerById(coProducerId);
    if (!coProducer || coProducer.amapId !== amapId) throw notFound('CoProducer');
    if (coProducer.leftOn) throw new DomainError(409, 'ALREADY_LEFT', 'this co-producer has already left the AMAP');
    const leftOn = CalendarDate.parse(input.leftOn, 'leftOn');
    if (leftOn.compareTo(this.today()) > 0) throw invalid('LEAVING_IN_FUTURE', 'leftOn cannot be after today');
    if (leftOn.compareTo(coProducer.joinedOn) < 0) throw invalid('LEAVING_BEFORE_JOINING', 'leftOn cannot be before the joining date');
    if (!(await this.repo.setCoProducerLeftOn(coProducerId, leftOn))) {
      throw new DomainError(409, 'ALREADY_LEFT', 'this co-producer has already left the AMAP');
    }
    return { ...coProducer, leftOn };
  }

  // A person's name and email, for lists that show who asked (e.g. a farm application).
  findPersonById(id: string) {
    return this.repo.findPerson(id);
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
      formerCoProducerOf: await Promise.all(roles.formerCoProducerAmapIds.map(amap)),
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
