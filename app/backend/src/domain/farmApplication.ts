import { randomUUID } from 'node:crypto';
import type { AccessService } from './access.js';
import type { CatalogueService } from './catalogue.js';
import { DomainError, invalid, notFound } from './errors.js';
import { parseRegion, type Region } from './region.js';
import { parseReason } from './rejection.js';
import type { SupplyService } from './supply.js';

// FR-08 (TP1, validated E-8): a new producer applies to an AMAP and its management decides; the process ends in the
// producer's registration. So the application is only kept, pending, until a manager decides. Approved: the farm
// (Producer) is registered, the applicant is its FarmMember with the role "Gestão", and it supplies the AMAP (ACTIVE).
// Rejected: no farm is registered; the application is kept with the reason the management gave. Farms already on the platform apply with the Supply link instead (supply.ts, T7).
// The application states name, location, main products and farming method (FR-08, E-8). Documents, the farm visit and
// the waiting list stay outside the application for now.
export const FARM_APPLICATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type FarmApplicationStatus = (typeof FARM_APPLICATION_STATUSES)[number];

export const FARMING_METHODS = ['ORGANIC', 'NOT_ORGANIC'] as const; // "organic or not" (E-8)
export type FarmingMethod = (typeof FARMING_METHODS)[number];

export interface FarmApplication {
  id: string;
  personId: string;
  amapId: string;
  farmName: string;
  region: Region; // where the farm is
  mainProducts: string;
  farmingMethod: FarmingMethod;
  status: FarmApplicationStatus;
  requestedAt: Date;
  decidedAt: Date | null;
  rejectionReason: string | null;
}

export interface FarmApplicationRepository {
  add(a: FarmApplication): Promise<FarmApplication>;
  find(id: string): Promise<FarmApplication | undefined>;
  listPending(amapId?: string): Promise<FarmApplication[]>; // oldest first
  listRejected(amapId: string): Promise<FarmApplication[]>; // last rejected first
  listByPerson(personId: string): Promise<FarmApplication[]>; // newest first
  // Only a pending application changes; false when it was decided meanwhile.
  decide(id: string, status: 'APPROVED' | 'REJECTED', at: Date, reason: string | null): Promise<boolean>;
}

export interface FarmApplicationInput {
  name?: unknown;
  region?: unknown;
  mainProducts?: unknown;
  farmingMethod?: unknown;
}

const MAX_PRODUCTS = 500; // fits, with the method and the region, in the Supply's application text
// What the AMAP's list of farms keeps of the application.
const summary = (a: FarmApplication) =>
  `${a.mainProducts} (modo de produção: ${a.farmingMethod === 'ORGANIC' ? 'biológico' : 'não biológico'})`;
const same = (a: string, b: string) => a.toLocaleLowerCase('pt') === b.toLocaleLowerCase('pt');

export class FarmApplicationService {
  constructor(
    private readonly repo: FarmApplicationRepository,
    private readonly catalogue: Pick<CatalogueService, 'createProducer' | 'listProducers'>,
    private readonly access: Pick<AccessService, 'farmManagementRole' | 'makeFarmMember' | 'rolesOf'>,
    private readonly supplies: Pick<SupplyService, 'suppliersOf' | 'changeByFarm' | 'changeByAmap'>,
  ) {}

  async apply(personId: string, amapId: string, input: FarmApplicationInput): Promise<FarmApplication> {
    await this.supplies.suppliersOf(amapId); // 404 for an unknown AMAP
    const farmName = typeof input.name === 'string' ? input.name.trim() : '';
    const mainProducts = typeof input.mainProducts === 'string' ? input.mainProducts.trim() : '';
    if (!farmName) throw invalid('INVALID_FIELD', 'name is required');
    const region = parseRegion(input.region);
    if (!mainProducts || mainProducts.length > MAX_PRODUCTS) {
      throw invalid('INVALID_PRODUCTS', `mainProducts is required, in at most ${MAX_PRODUCTS} characters`);
    }
    const farmingMethod = input.farmingMethod as FarmingMethod;
    if (!FARMING_METHODS.includes(farmingMethod)) throw invalid('INVALID_FARMING_METHOD', `farmingMethod must be one of ${FARMING_METHODS.join(', ')}`);
    if ((await this.repo.listByPerson(personId)).some((a) => a.status === 'PENDING')) {
      throw new DomainError(409, 'APPLICATION_PENDING', 'you already have an application waiting for an answer');
    }
    await this.requireFreeName(farmName);
    if ((await this.repo.listPending()).some((a) => same(a.farmName, farmName))) throw this.nameTaken();
    return this.repo.add({ id: randomUUID(), personId, amapId, farmName, region, mainProducts, farmingMethod, status: 'PENDING', requestedAt: new Date(), decidedAt: null, rejectionReason: null });
  }

  // The AMAP's applications waiting for an answer, or those it rejected (T7 review: the management still sees them).
  async ofAmap(amapId: string, status: unknown = 'PENDING') {
    if (status === 'PENDING') return this.repo.listPending(amapId);
    if (status === 'REJECTED') return this.repo.listRejected(amapId);
    throw invalid('INVALID_STATUS', 'status must be PENDING or REJECTED');
  }

  mine(personId: string) {
    return this.repo.listByPerson(personId);
  }

  async decide(amapId: string, id: string, status: unknown, reason?: unknown): Promise<FarmApplication> {
    if (status !== 'APPROVED' && status !== 'REJECTED') throw invalid('INVALID_STATUS', 'status must be APPROVED or REJECTED');
    const found = await this.repo.find(id);
    if (!found || found.amapId !== amapId) throw notFound('Farm application');
    const rejectionReason = status === 'REJECTED' ? parseReason(reason) : null;
    if (status === 'APPROVED') {
      // only a co-producer of the AMAP applies with a new farm: they must still be one (T7 review)
      if (!(await this.access.rolesOf(found.personId)).coProducerAmapIds.includes(amapId)) {
        throw new DomainError(409, 'APPLICANT_LEFT', 'the person who applied is no longer a co-producer of the AMAP');
      }
      await this.requireFreeName(found.farmName);
    }
    const at = new Date();
    if (!(await this.repo.decide(id, status, at, rejectionReason))) {
      throw new DomainError(409, 'ALREADY_DECIDED', 'this application was already answered');
    }
    if (status === 'APPROVED') {
      const producer = await this.catalogue.createProducer({ name: found.farmName });
      const role = await this.access.farmManagementRole(producer.id);
      await this.access.makeFarmMember(found.personId, producer.id, [role.id]);
      await this.supplies.changeByFarm(producer.id, amapId, { status: 'APPLIED', application: summary(found) });
      await this.supplies.changeByAmap(amapId, producer.id, { status: 'ACTIVE' });
    }
    return { ...found, status, decidedAt: at, rejectionReason };
  }

  private nameTaken() {
    return new DomainError(409, 'FARM_NAME_TAKEN', 'there is already a farm with this name');
  }

  private async requireFreeName(name: string) {
    if ((await this.catalogue.listProducers()).some((p) => same(p.name, name))) throw this.nameTaken();
  }
}
