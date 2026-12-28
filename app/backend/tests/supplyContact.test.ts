import { describe, expect, it } from 'vitest';
import { SupplyService } from '../src/domain/supply.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { InMemorySubscriptionPeriodRepository } from '../src/repositories/inMemorySubscriptionPeriodRepository.js';
import { InMemorySupplyRepository } from '../src/repositories/inMemorySupplyRepository.js';

// A farm with no contact email is still told through its people's accounts: the AMAP's screen must not say otherwise.
describe('US2: who can be told about a farm', () => {
  it('lists how many people of the farm have an account', async () => {
    const catalogue = new InMemoryCatalogueRepository();
    const periods = new InMemorySubscriptionPeriodRepository();
    const supplies = new InMemorySupplyRepository();
    await periods.addAmap({ id: 'porto', name: 'AMAP Porto' });
    await catalogue.addProducer({ id: 'bio', name: 'BioGoods', email: null });
    await supplies.save({ producerId: 'bio', amapId: 'porto', status: 'ACTIVE', application: null }, undefined);
    const service = new SupplyService(supplies, catalogue, periods, async () => 2);
    expect((await service.suppliersOf('porto'))[0].peopleWithAccount).toBe(2);
  });
});
