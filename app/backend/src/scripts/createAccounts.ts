import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { AccessService, newPassword } from '../domain/access.js';
import { CatalogueService } from '../domain/catalogue.js';
import { SubscriptionPeriodService } from '../domain/subscriptionPeriod.js';
import { ConsoleEmailSender } from '../notifications/consoleEmailSender.js';
import { PrismaAccessRepository } from '../repositories/prismaAccessRepository.js';
import { PrismaCatalogueRepository } from '../repositories/prismaCatalogueRepository.js';
import { PrismaSubscriptionPeriodRepository } from '../repositories/prismaSubscriptionPeriodRepository.js';

// Task T6: creates the accounts of the pilot (no user story asks for sign-up in Sprint 1; decided by Bruno on 09/12).
// Reads a JSON file like accounts.example.json, from the path given or from standard input. It can be run again:
// existing people (same email), AMAPs and farms (same name) are reused and only the missing roles are added.
// A new person gets the file's "password" (one for everyone, or one per person), or else a random password printed
// once here. The file is never committed (the repository is public). A farm's first person gets the FarmRole "Gestão"
// with every permission.
//
// Locally:     npm run accounts:create -w backend -- accounts.json
// On hpserver: docker compose -f docker-compose.prod.yml exec -T backend node dist/scripts/createAccounts.js < accounts.json

interface AccountInput {
  name: string;
  email: string;
  fairAdministrator?: boolean;
  manages?: string[]; // AMAP names
  coProducerOf?: string[]; // AMAP names
  farms?: string[]; // Producer names: the person gets the farm's "Gestão" role
  password?: string; // this person's first password (at least 8 characters)
}

async function main() {
  const file = process.argv[2];
  const input = JSON.parse(readFileSync(file ?? 0, 'utf8')) as { password?: string; people: AccountInput[] };
  const accounts = input.people;
  const db = new PrismaClient();
  try {
    const catalogueRepository = new PrismaCatalogueRepository(db);
    const periodRepository = new PrismaSubscriptionPeriodRepository(db);
    const catalogue = new CatalogueService(catalogueRepository);
    const periods = new SubscriptionPeriodService(periodRepository, { ready: false, activeProducersOf: async () => [] }, new ConsoleEmailSender());
    const access = new AccessService(new PrismaAccessRepository(db), catalogueRepository, periodRepository);

    const amapId = async (name: string) =>
      (await periods.listAmaps()).find((a) => a.name === name)?.id ?? (await periods.createAmap({ name })).id;
    const producerId = async (name: string) =>
      (await catalogue.listProducers()).find((p) => p.name === name)?.id ?? (await catalogue.createProducer({ name })).id;

    for (const a of accounts) {
      let person = await access.findPersonByEmail(a.email);
      if (person) {
        console.log(`${a.email}: already exists, roles updated`);
      } else {
        const given = a.password ?? input.password;
        const password = given ?? newPassword();
        person = await access.createPerson({ name: a.name, email: a.email, password });
        console.log(`${a.email}: created, ${given ? 'password from the file' : `password ${password}`}`);
      }
      if (a.fairAdministrator) await access.makeFairAdministrator(person.id);
      for (const name of a.manages ?? []) await access.makeAmapManager(person.id, await amapId(name));
      for (const name of a.coProducerOf ?? []) await access.makeCoProducer(person.id, await amapId(name));
      for (const name of a.farms ?? []) {
        const farm = await producerId(name);
        await access.makeFarmMember(person.id, farm, [(await access.farmManagementRole(farm)).id]);
      }
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
