import type { FarmApplication, FarmApplicationRepository } from '../domain/farmApplication.js';

export class InMemoryFarmApplicationRepository implements FarmApplicationRepository {
  private readonly all: FarmApplication[] = []; // oldest first

  async add(a: FarmApplication) {
    this.all.push({ ...a });
    return a;
  }
  async find(id: string) {
    const found = this.all.find((a) => a.id === id);
    return found && { ...found };
  }
  async listPending(amapId?: string) {
    return this.all.filter((a) => a.status === 'PENDING' && (!amapId || a.amapId === amapId)).map((a) => ({ ...a }));
  }
  async listRejected(amapId: string) {
    return this.all
      .filter((a) => a.status === 'REJECTED' && a.amapId === amapId)
      .map((a) => ({ ...a }))
      .sort((a, b) => b.decidedAt!.getTime() - a.decidedAt!.getTime());
  }
  async listByPerson(personId: string) {
    return this.all.filter((a) => a.personId === personId).map((a) => ({ ...a })).reverse();
  }
  async decide(id: string, status: 'APPROVED' | 'REJECTED', at: Date, rejectionReason: string | null) {
    const found = this.all.find((a) => a.id === id && a.status === 'PENDING');
    if (!found) return false;
    Object.assign(found, { status, decidedAt: at, rejectionReason });
    return true;
  }
}
