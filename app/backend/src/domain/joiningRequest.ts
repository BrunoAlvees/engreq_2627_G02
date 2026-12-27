import { randomUUID } from 'node:crypto';
import type { AccessService } from './access.js';
import { invalid, notFound } from './errors.js';
import type { SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { DomainError } from './types.js';

// T7 (FR-02, FR-03, FR-05; professor 16/12: "how do people find an AMAP?"). A signed-in person asks to join an AMAP,
// accepting its terms; a manager of that AMAP approves or rejects the request (Q-T7-1 provisional). On approval the
// person becomes a CoProducer of that AMAP from that day and can subscribe (US4).
// Domain model proposal (Bruno owns the model): JoiningRequest (Person 1 — * JoiningRequest * — 1 AMAP).

export const JOINING_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type JoiningRequestStatus = (typeof JOINING_REQUEST_STATUSES)[number];

export interface JoiningRequest {
  id: string;
  personId: string;
  amapId: string;
  status: JoiningRequestStatus;
  // FR-05 (Q-T7-4 provisional): one checkbox "I accept the AMAP's terms", with the moment it was ticked. The terms
  // documents themselves stay in the backlog (FR-39).
  termsAcceptedAt: Date;
  requestedAt: Date;
  decidedAt: Date | null;
  decidedById: string | null; // the Person (AMAP manager) who decided
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface JoiningRequestRepository {
  add(r: JoiningRequest): Promise<JoiningRequest>;
  find(id: string): Promise<JoiningRequest | undefined>;
  listByAmap(amapId: string, status?: JoiningRequestStatus): Promise<JoiningRequest[]>; // oldest first
  listByPerson(personId: string): Promise<JoiningRequest[]>; // newest first
  // Records the decision only if the request is still pending; false when another manager decided first.
  decide(id: string, status: Exclude<JoiningRequestStatus, 'PENDING'>, decidedById: string, at: Date): Promise<boolean>;
}

// What the screens show: the request with the AMAP's name (the person's own list) or the person (the managers' list).
export interface JoiningRequestView {
  id: string;
  amap: { id: string; name: string };
  person: { id: string; name: string; email: string; phone: string | null };
  status: JoiningRequestStatus;
  termsAcceptedAt: string;
  requestedAt: string;
  decidedAt: string | null;
}

export class JoiningService {
  constructor(
    private readonly requests: JoiningRequestRepository,
    private readonly access: AccessService,
    private readonly periods: SubscriptionPeriodRepository,
  ) {}

  // AC2: the request is pending. Refused when the terms are not accepted (422), when the person is already a
  // co-producer there or already has a pending request (409).
  async request(personId: string, amapId: string, input: { acceptTerms?: unknown }): Promise<JoiningRequestView> {
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    if (input.acceptTerms !== true) throw invalid('TERMS_NOT_ACCEPTED', "the AMAP's terms must be accepted");
    const roles = await this.access.rolesOf(personId);
    if (roles.coProducerAmapIds.includes(amapId)) {
      throw new DomainError(409, 'ALREADY_MEMBER', 'you are already a co-producer of this AMAP');
    }
    const mine = await this.requests.listByPerson(personId);
    if (mine.some((r) => r.amapId === amapId && r.status === 'PENDING')) {
      throw new DomainError(409, 'REQUEST_PENDING', 'you already asked to join this AMAP');
    }
    const now = new Date();
    const saved = await this.requests.add({
      id: randomUUID(), personId, amapId, status: 'PENDING', termsAcceptedAt: now, requestedAt: now, decidedAt: null, decidedById: null,
    });
    return this.view(saved);
  }

  // AC5: the person's own requests and their state, newest first.
  async mine(personId: string): Promise<JoiningRequestView[]> {
    return Promise.all((await this.requests.listByPerson(personId)).map((r) => this.view(r)));
  }

  // AC3: the requests of one AMAP, for its managers; `status` filters (the screen asks for the pending ones).
  async ofAmap(amapId: string, status?: unknown): Promise<JoiningRequestView[]> {
    if (!(await this.periods.findAmap(amapId))) throw notFound('AMAP');
    if (status !== undefined && !JOINING_REQUEST_STATUSES.includes(status as JoiningRequestStatus)) {
      throw invalid('INVALID_STATUS', 'status must be PENDING, APPROVED or REJECTED');
    }
    const list = await this.requests.listByAmap(amapId, status as JoiningRequestStatus | undefined);
    return Promise.all(list.map((r) => this.view(r)));
  }

  // AC3, AC4: a manager approves or rejects a pending request. On approval the person becomes a CoProducer of the
  // AMAP from today (the joining date, brief v2 US7) and can subscribe (US4).
  async decide(amapId: string, requestId: string, managerId: string, input: { status?: unknown }): Promise<JoiningRequestView> {
    const current = await this.requests.find(requestId);
    if (!current || current.amapId !== amapId) throw notFound('JoiningRequest');
    if (input.status !== 'APPROVED' && input.status !== 'REJECTED') {
      throw invalid('INVALID_STATUS', 'status must be APPROVED or REJECTED');
    }
    if (current.status !== 'PENDING' || !(await this.requests.decide(requestId, input.status, managerId, new Date()))) {
      throw new DomainError(409, 'ALREADY_DECIDED', 'this request was already approved or rejected');
    }
    if (input.status === 'APPROVED') await this.access.makeCoProducer(current.personId, amapId);
    return this.view((await this.requests.find(requestId)) as JoiningRequest);
  }

  private async view(r: JoiningRequest): Promise<JoiningRequestView> {
    const person = await this.access.findPerson(r.personId);
    return {
      id: r.id,
      amap: { id: r.amapId, name: (await this.periods.findAmap(r.amapId))?.name ?? '' },
      person: { id: r.personId, name: person?.name ?? '', email: person?.email ?? '', phone: person?.phone ?? null },
      status: r.status,
      termsAcceptedAt: r.termsAcceptedAt.toISOString(),
      requestedAt: r.requestedAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
    };
  }
}
