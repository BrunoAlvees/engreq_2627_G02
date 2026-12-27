import { Prisma, type PrismaClient } from '@prisma/client';
import type { JoiningRequest, JoiningRequestRepository, JoiningRequestStatus } from '../domain/joiningRequest.js';
import { DomainError } from '../domain/types.js';

// PostgreSQL storage of the joining requests (task T7).
export class PrismaJoiningRequestRepository implements JoiningRequestRepository {
  constructor(private readonly db: PrismaClient) {}

  // The partial unique index of the migration refuses a second PENDING request sent at the same moment.
  async add(r: JoiningRequest) {
    try {
      return await this.db.joiningRequest.create({ data: r });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new DomainError(409, 'REQUEST_PENDING', 'you already asked to join this AMAP');
      }
      throw e;
    }
  }
  async find(id: string) {
    return (await this.db.joiningRequest.findUnique({ where: { id } })) ?? undefined;
  }
  async listByAmap(amapId: string, status?: JoiningRequestStatus) {
    return this.db.joiningRequest.findMany({ where: { amapId, ...(status ? { status } : {}) }, orderBy: { requestedAt: 'asc' } });
  }
  async listByPerson(personId: string) {
    return this.db.joiningRequest.findMany({ where: { personId }, orderBy: { requestedAt: 'desc' } });
  }
  // Only a pending request changes: two managers deciding at once cannot both win.
  async decide(id: string, status: Exclude<JoiningRequestStatus, 'PENDING'>, decidedById: string, at: Date) {
    const { count } = await this.db.joiningRequest.updateMany({ where: { id, status: 'PENDING' }, data: { status, decidedById, decidedAt: at } });
    return count === 1;
  }
}
