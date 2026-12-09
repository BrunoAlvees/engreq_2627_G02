import type { CatalogueRepository } from '../domain/catalogue.js';
import type { ProducerContact, ProducerDirectory } from '../domain/notification.js';
import type { SupplyRepository } from '../domain/supply.js';

// US2 step 5b, proposal P6: the producers to notify are those that actively supply the AMAP. Their address is the
// farm's contact email; a farm with no email is still listed, and the opening reports it as not notified.
// When the farm's people exist (FarmMember, task T6), this is the place to add their emails.
export class SupplyProducerDirectory implements ProducerDirectory {
  readonly ready = true;

  constructor(
    private readonly supplies: SupplyRepository,
    private readonly catalogue: CatalogueRepository,
  ) {}

  async activeProducersOf(amapId: string): Promise<ProducerContact[]> {
    const contacts: ProducerContact[] = [];
    for (const s of await this.supplies.listByAmap(amapId)) {
      if (!s.active) continue;
      const producer = await this.catalogue.findProducer(s.producerId);
      if (producer) contacts.push({ id: producer.id, name: producer.name, email: producer.email });
    }
    return contacts.sort((a, b) => a.name.localeCompare(b.name));
  }
}
