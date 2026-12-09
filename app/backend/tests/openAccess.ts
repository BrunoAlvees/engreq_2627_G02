import type { Actor, Authenticator } from '../src/domain/access.js';

// Only for the tests of the user stories (US1 to US3, P6): every call is made by someone allowed to do everything, so
// those tests keep checking the stories, and tests/access.test.ts checks who may do what (task T6).
// Production never uses this: src/server.ts passes the real AccessService.
// The rules (src/access/policy.ts) ask `managedAmapIds.includes(...)` and `farms.some(...)`: both always say yes here.
const always = <T extends object>(list: T, method: string) =>
  new Proxy(list, { get: (target, key) => (key === method ? () => true : Reflect.get(target, key)) });

export const openAccess: Authenticator = {
  async actorFor(): Promise<Actor> {
    return {
      personId: 'test-person',
      fairAdministrator: true,
      managedAmapIds: always<string[]>([], 'includes'),
      coProducerAmapIds: always<string[]>([], 'includes'),
      farms: always<Actor['farms']>([], 'some'),
    };
  },
};
