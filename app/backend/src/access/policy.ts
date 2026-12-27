import { type NextFunction, type Request, type Response, Router } from 'express';
import type { Actor, Authenticator, FarmPermission } from '../domain/access.js';
import type { SubscriptionPeriodService } from '../domain/subscriptionPeriod.js';
import type { SupplyService } from '../domain/supply.js';
import { DomainError } from '../domain/types.js';
import { sessionToken } from './cookies.js';

// Task T6: who may call what. All the rules are here, in one table, so the report's activity diagrams (authorisations)
// and the code say the same thing. Rules (TP1 NFR-04):
// - without a session only the health check and login work (401 UNAUTHENTICATED);
// - reading needs a session; Sprint 1 does not hide data between signed-in people yet (backlog: NFR-04 in full),
//   except what each person owes or is owed (US5): only the AMAP's managers read it;
// - creating AMAPs and farms: the FAIR administrator;
// - a farm's catalogue (US1) and offers (US3): its FarmMembers whose FarmRoles allow it; uploading a photo: any farm
//   with CATALOGUE (or FAIR);
// - an AMAP's periods, delivery dates, opening (US2), producers (P6) and amounts and balances (US5): its AMAPManagers;
// - subscribing to a period's offers (US4): the co-producers of the period's AMAP, each only their own;
// - a farm's basket compositions per delivery date (US8): its FarmMembers with OFFER;
// - a co-producer's exclusions of products in a basket (US9): the co-producer (own subscriptions only) and the farm that
//   delivers the basket (OFFER for the composition view, DELIVERIES for the delivery view); no one else, not even the AMAP's managers (NFR-06);
// - a farm's deliveries (US6): its FarmMembers with DELIVERIES, reading and recording (co-producer names, NFR-04);
// - a farm's contact email: the farm (MEMBERS permission), a manager of an AMAP the farm supplies, or FAIR.
// Anything else 403 FORBIDDEN. A change (POST/PUT/PATCH/DELETE) with no rule below is refused: a new route (US4 to US7)
// must add its rule here.

declare module 'express-serve-static-core' {
  interface Request {
    actor?: Actor;
    authorised?: boolean; // a rule below allowed this change
  }
}

type Rule = (actor: Actor, req: Request) => boolean | Promise<boolean>;

export const can = {
  farm: (actor: Actor, producerId: string, permission: FarmPermission) =>
    actor.farms.some((f) => f.producerId === producerId && f.permissions.includes(permission)),
  anyFarm: (actor: Actor, permission: FarmPermission) => actor.farms.some((f) => f.permissions.includes(permission)),
  manage: (actor: Actor, amapId: string) => actor.managedAmapIds.includes(amapId),
};

const forbidden = () => new DomainError(403, 'FORBIDDEN', 'You are not allowed to do this');
const param = (req: Request, name: string) => String(req.params[name] ?? '');

export function accessPolicy(deps: {
  authenticator: Authenticator;
  periods: SubscriptionPeriodService;
  supplies: SupplyService;
}): Router {
  const router = Router();

  // The AMAP of a period, for the rules on /subscription-periods/:id. Unknown period: let the route answer 404.
  const managesPeriodAmap: Rule = async (actor, req) => {
    try {
      const period = await deps.periods.getPeriod(param(req, 'id'));
      return can.manage(actor, period.amapId);
    } catch (e) {
      if (e instanceof DomainError && e.status === 404) return true;
      throw e;
    }
  };
  // US4: a co-producer of the period's AMAP. Unknown period: let the route answer 404.
  const coProducerOfPeriodAmap: Rule = async (actor, req) => {
    try {
      const period = await deps.periods.getPeriod(param(req, 'id'));
      return actor.coProducerAmapIds.includes(period.amapId);
    } catch (e) {
      if (e instanceof DomainError && e.status === 404) return true;
      throw e;
    }
  };
  const admin: Rule = (actor) => actor.fairAdministrator;
  const farm =
    (permission: FarmPermission): Rule =>
    (actor, req) =>
      can.farm(actor, param(req, 'producerId'), permission);
  const managesAmap: Rule = (actor, req) => can.manage(actor, param(req, 'amapId'));
  const farmContact: Rule = async (actor, req) => {
    const producerId = param(req, 'producerId');
    if (actor.fairAdministrator || can.farm(actor, producerId, 'MEMBERS')) return true;
    try {
      const amaps = await deps.supplies.amapsOf(producerId);
      return amaps.some((a) => can.manage(actor, a.amap.id));
    } catch (e) {
      if (e instanceof DomainError && e.status === 404) return true;
      throw e;
    }
  };

  // 1. Who is calling: the session cookie gives the actor; without it, only the public routes.
  router.use(async (req: Request, _res: Response, next: NextFunction) => {
    req.actor = await deps.authenticator.actorFor(sessionToken(req));
    const isPublic =
      req.path === '/health' || req.path.startsWith('/health/') || (req.method === 'POST' && req.path === '/sessions');
    if (!req.actor && !isPublic) throw new DomainError(401, 'UNAUTHENTICATED', 'Sign in first');
    next();
  });

  // 2. What they may change.
  const rule = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, check: Rule) =>
    router[method](path, async (req: Request, _res: Response, next: NextFunction) => {
      if (!(await check(req.actor as Actor, req))) throw forbidden();
      req.authorised = true;
      next();
    });

  rule('delete', '/sessions/current', () => true);
  rule('post', '/amaps', admin);
  rule('post', '/producers', admin);
  rule('patch', '/producers/:producerId', farmContact);

  rule('post', '/product-families', (a) => a.fairAdministrator || can.anyFarm(a, 'CATALOGUE'));
  rule('post', '/product-types', (a) => a.fairAdministrator || can.anyFarm(a, 'CATALOGUE'));
  rule('post', '/packaging-types', (a) => a.fairAdministrator || can.anyFarm(a, 'CATALOGUE'));
  for (const kind of ['products', 'simple-offers', 'baskets']) {
    rule('post', `/producers/:producerId/${kind}`, farm('CATALOGUE'));
    rule('put', `/producers/:producerId/${kind}/:id`, farm('CATALOGUE'));
    rule('delete', `/producers/:producerId/${kind}/:id`, farm('CATALOGUE'));
  }
  rule('post', '/photos', (a) => a.fairAdministrator || can.anyFarm(a, 'CATALOGUE'));
  rule('post', '/producers/:producerId/period-offers', farm('OFFER'));
  rule('put', '/producers/:producerId/period-offers/:id', farm('OFFER'));
  // US8: the farm's people with OFFER read, define and publish the composition of a basket on each date (AC6), and read
  // what was delivered per product to plan production (AC5). A co-producer reads the compositions of their own subscriptions
  // (GET /subscriptions/:subscriptionId/basket-compositions: the service answers 404 for anyone else's).
  rule('get', '/producers/:producerId/period-offers/:periodOfferId/basket-compositions', farm('OFFER'));
  rule('put', '/producers/:producerId/period-offers/:periodOfferId/basket-compositions/:basketId/:deliveryDateId', farm('OFFER'));
  rule('post', '/producers/:producerId/period-offers/:periodOfferId/basket-compositions/:basketId/:deliveryDateId/publication', farm('OFFER'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/delivered-products', farm('OFFER'));

  rule('post', '/amaps/:amapId/subscription-periods', managesAmap);
  rule('patch', '/subscription-periods/:id', managesPeriodAmap);
  rule('delete', '/subscription-periods/:id', managesPeriodAmap);
  rule('post', '/subscription-periods/:id/delivery-dates', managesPeriodAmap);
  rule('delete', '/subscription-periods/:id/delivery-dates/:dateId', managesPeriodAmap);
  rule('post', '/subscription-periods/:id/opening', managesPeriodAmap);
  rule('put', '/subscription-periods/:id/subscription-deadline', managesPeriodAmap);
  rule('put', '/amaps/:amapId/producers/:producerId', managesAmap);
  // US5: calculating and reading the amounts to pay and to receive of a period (personal financial data).
  rule('post', '/subscription-periods/:id/account-statements', managesPeriodAmap);
  rule('get', '/subscription-periods/:id/account-statements', managesPeriodAmap);
  // US4: a co-producer subscribes to an offer of a period of their AMAP; they change or cancel only their own
  // subscriptions (the service answers 404 for anyone else's).
  rule('post', '/subscription-periods/:id/subscriptions', coProducerOfPeriodAmap);
  rule('get', '/subscription-periods/:id/my-subscriptions', coProducerOfPeriodAmap);
  rule('put', '/subscriptions/:subscriptionId', (a) => a.coProducerAmapIds.length > 0);
  rule('delete', '/subscriptions/:subscriptionId', (a) => a.coProducerAmapIds.length > 0);
  // US4 phase 2: paying one's own subscription by card (Stripe test mode).
  rule('post', '/subscriptions/:subscriptionId/checkout', (a) => a.coProducerAmapIds.length > 0);
  rule('post', '/subscriptions/:subscriptionId/payments', (a) => a.coProducerAmapIds.length > 0);
  // US4 payments (Bruno, 10/12): the AMAP's managers follow the payments and record those made outside the app.
  rule('get', '/subscription-periods/:id/subscriptions', managesPeriodAmap);
  rule('post', '/subscription-periods/:id/subscriptions/:subscriptionId/payments', managesPeriodAmap);
  // US7: the management KPIs of a period (values per producer and co-producer).
  rule('get', '/subscription-periods/:id/kpis', managesPeriodAmap);
  // US6: a farm reads and records its own deliveries (who gets what): its people with DELIVERIES.
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries', farm('DELIVERIES'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId', farm('DELIVERIES'));
  rule('put', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId', farm('DELIVERIES'));

  // US9 (AC5): a co-producer's exclusions are seen only by them and by the farm that delivers the basket. The co-producer
  // reads and sets those of their own subscriptions (the service answers 404 for anyone else's); the farm's people with
  // OFFER read them while defining the compositions (US8), those with DELIVERIES while delivering (US6).
  rule('get', '/subscriptions/:subscriptionId/exclusions', (a) => a.coProducerAmapIds.length > 0);
  rule('put', '/subscriptions/:subscriptionId/exclusions/:basketId', (a) => a.coProducerAmapIds.length > 0);
  rule('delete', '/subscriptions/:subscriptionId/exclusions/:basketId', (a) => a.coProducerAmapIds.length > 0);
  rule('get', '/producers/:producerId/period-offers/:periodOfferId/exclusions', farm('OFFER'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId/exclusions', farm('DELIVERIES'));

  // 3. Changes without a rule are refused (login is public).
  router.use((req: Request, _res: Response, next: NextFunction) => {
    const reading = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
    const login = req.method === 'POST' && req.path === '/sessions';
    if (!reading && !login && !req.authorised) throw forbidden();
    next();
  });

  return router;
}
