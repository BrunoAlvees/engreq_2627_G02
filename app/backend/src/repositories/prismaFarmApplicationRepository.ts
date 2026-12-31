import { Prisma, type PrismaClient } from '@prisma/client';
import type { FarmApplication, FarmApplicationRepository } from '../domain/farmApplication.js';
import { DomainError } from '../domain/types.js';

// PostgreSQL storage of the farm applications (FR-08).
export class PrismaFarmApplicationRepository implements FarmApplicationRepository {
  constructor(private readonly db: PrismaClient) {}

  // The partial unique index of the migration refuses a second PENDING application sent at the same moment.
  async add(a: FarmApplication) {
    try {
      return await this.db.farmApplication.create({ data: a });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new DomainError(409, 'APPLICATION_PENDING', 'you already have an application waiting for an answer');
      }
      throw e;
    }
  }
  async find(id: string) {
    return (await this.db.farmApplication.findUnique({ where: { id } })) ?? undefined;
  }
  async listPending(amapId?: string) {
    return this.db.farmApplication.findMany({ where: { status: 'PENDING', ...(amapId ? { amapId } : {}) }, orderBy: { requestedAt: 'asc' } });
  }
  async listRejected(amapId: string) {
    return this.db.farmApplication.findMany({ where: { amapId, status: 'REJECTED' }, orderBy: { decidedAt: 'desc' } });
  }
  async listByPerson(personId: string) {
    return this.db.farmApplication.findMany({ where: { personId }, orderBy: { requestedAt: 'desc' } });
  }
  async decide(id: string, status: 'APPROVED' | 'REJECTED', at: Date, rejectionReason: string | null) {
    const changed = await this.db.farmApplication.updateMany({ where: { id, status: 'PENDING' }, data: { status, decidedAt: at, rejectionReason } });
    return changed.count === 1;
  }
}
