import type { AccessRepository } from '../domain/access.js';
import type { CatalogueRepository } from '../domain/catalogue.js';
import type { ProducerContact, ProducerDirectory } from '../domain/notification.js';
import { isActiveSupply, type SupplyRepository } from '../domain/supply.js';

// US2 step 5b, proposal P6: the producers to notify are those that actively supply the AMAP. Their addresses are
// the farm's contact email and the emails of the farm's people (FarmMember, task T6); a farm with no address is
// still listed, and the opening reports it as not notified.
export class SupplyProducerDirectory implements ProducerDirectory {
  readonly ready = true;

  constructor(
    private readonly supplies: SupplyRepository,
    private readonly catalogue: CatalogueRepository,
    // Optional so the tests of US2 and US3 that do not need people can leave it out.
    private readonly people?: Pick<AccessRepository, 'listFarmMembers' | 'findPerson'>,
  ) {}

  async activeProducersOf(amapId: string): Promise<ProducerContact[]> {
    const contacts: ProducerContact[] = [];
    for (const s of await this.supplies.listByAmap(amapId)) {
      if (!isActiveSupply(s)) continue;
      const producer = await this.catalogue.findProducer(s.producerId);
      if (!producer) continue;
      contacts.push({ id: producer.id, name: producer.name, email: producer.email, memberEmails: await this.memberEmails(producer.id) });
    }
    return contacts.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async memberEmails(producerId: string): Promise<string[]> {
    if (!this.people) return [];
    const emails: string[] = [];
    for (const m of await this.people.listFarmMembers(producerId)) {
      const person = await this.people.findPerson(m.personId);
      if (person) emails.push(person.email);
    }
    return emails;
  }
}
