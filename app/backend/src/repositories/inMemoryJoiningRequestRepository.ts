import type { JoiningRequest, JoiningRequestRepository, JoiningRequestStatus } from '../domain/joiningRequest.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryJoiningRequestRepository implements JoiningRequestRepository {
  private requests: JoiningRequest[] = [];

  async add(r: JoiningRequest) {
    this.requests.push({ ...r });
    return { ...r };
  }
  async find(id: string) {
    const r = this.requests.find((x) => x.id === id);
    return r && { ...r };
  }
  async listByAmap(amapId: string, status?: JoiningRequestStatus) {
    return this.requests
      .filter((r) => r.amapId === amapId && (!status || r.status === status))
      .sort((a, b) => a.requestedAt.getTime() - b.requestedAt.getTime())
      .map((r) => ({ ...r }));
  }
  async listByPerson(personId: string) {
    return this.requests
      .filter((r) => r.personId === personId)
      .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime())
      .map((r) => ({ ...r }));
  }
  async decide(id: string, status: Exclude<JoiningRequestStatus, 'PENDING'>, decidedById: string, at: Date) {
    const r = this.requests.find((x) => x.id === id);
    if (!r || r.status !== 'PENDING') return false;
    Object.assign(r, { status, decidedById, decidedAt: at });
    return true;
  }
}
