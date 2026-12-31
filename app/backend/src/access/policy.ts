import { type NextFunction, type Request, type Response, Router } from 'express';
import type { Actor, Authenticator, FarmPermission } from '../domain/access.js';
import type { SubscriptionPeriodService } from '../domain/subscriptionPeriod.js';
import type { SupplyService } from '../domain/supply.js';
import { DomainError } from '../domain/types.js';
import { sessionToken } from './cookies.js';

// Task T6: who may call what. All the rules are here, in one table, so the report's activity diagrams (authorisations)
// and the code say the same thing. Rules (TP1 NFR-04):
// - without a session only the health check, login, creating an account and the password link work (T7)
//   (401 UNAUTHENTICATED), and reading the public offer of the active AMAPs under /public and the uploaded photos
//   (US10; GET only, a change there has no rule and is refused);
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
// - a farm's contact email: the farm (MEMBERS permission), a manager of an AMAP linked to the farm (T7: also by an
//   invitation not answered yet), or FAIR;
// - T7: any signed-in person asks to join an AMAP and reads their own requests; the AMAP's managers read its
//   requests and co-producers (personal data, NFR-04), decide the requests and record who left;
// - T7: an AMAP's managers (read and name): FAIR (the first one, AC10) or its managers (AC12);
// - T7: a farm's people: FAIR reads them and names the first one (AC11); its people with MEMBERS read, add, change
//   and remove them and define the farm's roles (AC12, AC15 to AC17);
// - T7: the link farm-AMAP (FR-08): the AMAP's managers invite, approve, reject (under /amaps); the farm's people with
//   MEMBERS apply, accept, decline (under /producers; provisional: the permission of the farm's management).
// - T8: a person's own notifications (any signed-in person); an AMAP's notifications: its AMAPManagers.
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
// Changes anyone may make without a session: sign in (T6), create an account, ask for and use a password link (T7).
const PUBLIC_POSTS = ['/sessions', '/people', '/password-reset-requests', '/password-resets'];
const publicChange = (req: Request) => req.method === 'POST' && PUBLIC_POSTS.includes(req.path);
// US10 (AC1, AC3, AC5): a visitor reads the active AMAPs and their offer under /public, and the uploaded photos of the
// products, baskets and farms they show (/photos/<id>: random ids, catalogue images only; open decision for the
// owner). Reading only.
const publicRead = (req: Request) =>
  (req.method === 'GET' || req.method === 'HEAD') &&
  (req.path === '/public' || req.path.startsWith('/public/') || /^\/photos\/[^/]+$/.test(req.path));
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
  // T7 review: a co-producer, or one who left (they still see and pay what they subscribed).
  const everCoProducer: Rule = (actor) => actor.coProducerAmapIds.length + actor.formerCoProducerAmapIds.length > 0;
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
      // T7: any link, also an invitation not answered yet, so the manager can type the contact email of the farm
      // they invite (US2, addSupplier). Open decision for the owner: require the farm's acceptance first.
      return amaps.some((a) => a.status !== 'REJECTED' && can.manage(actor, a.amap.id));
    } catch (e) {
      if (e instanceof DomainError && e.status === 404) return true;
      throw e;
    }
  };

  // 1. Who is calling: the session cookie gives the actor; without it, only the public routes.
  router.use(async (req: Request, _res: Response, next: NextFunction) => {
    req.actor = await deps.authenticator.actorFor(sessionToken(req));
    const isPublic = req.path === '/health' || req.path.startsWith('/health/') || publicChange(req) || publicRead(req);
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
  rule('put', '/amaps/:amapId/region', admin); // US10: the region of an AMAP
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
  rule('delete', '/producers/:producerId/period-offers/:periodOfferId/basket-compositions/:basketId/:deliveryDateId', farm('OFFER'));
  rule('post', '/producers/:producerId/period-offers/:periodOfferId/basket-compositions/:basketId/:deliveryDateId/publication', farm('OFFER'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/subscribed-products', farm('OFFER'));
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
  // US5 Sprint 2: payments through the AMAP (account aggregation), recorded and read by the AMAP's managers.
  rule('post', '/subscription-periods/:id/amap-payments', managesPeriodAmap);
  rule('get', '/subscription-periods/:id/amap-payments', managesPeriodAmap);
  // US4: a co-producer subscribes to an offer of a period of their AMAP; they change or cancel only their own
  // subscriptions (the service answers 404 for anyone else's).
  rule('post', '/subscription-periods/:id/subscriptions', coProducerOfPeriodAmap);
  rule('get', '/subscription-periods/:id/my-subscriptions', async (actor, req) =>
    coProducerOfPeriodAmap({ ...actor, coProducerAmapIds: [...actor.coProducerAmapIds, ...actor.formerCoProducerAmapIds] }, req));
  rule('put', '/subscriptions/:subscriptionId', (a) => a.coProducerAmapIds.length > 0);
  rule('delete', '/subscriptions/:subscriptionId', (a) => a.coProducerAmapIds.length > 0);
  // US4 phase 2: paying one's own subscription by card (Stripe test mode).
  rule('post', '/subscriptions/:subscriptionId/checkout', everCoProducer);
  rule('post', '/subscriptions/:subscriptionId/payments', everCoProducer);
  // US4 payments (Bruno, 10/12): the AMAP's managers follow the payments and record those made outside the app.
  rule('get', '/subscription-periods/:id/subscriptions', managesPeriodAmap);
  rule('post', '/subscription-periods/:id/subscriptions/:subscriptionId/payments', managesPeriodAmap);
  // US7: the management KPIs of a period (values per producer and co-producer).
  rule('get', '/subscription-periods/:id/kpis', managesPeriodAmap);
  // US7 Sprint 2 (AC-K9): K6 per product of a period and K7 the time the AMAP's co-producers stay (personal data).
  rule('get', '/subscription-periods/:id/kpis/products', managesPeriodAmap);
  rule('get', '/amaps/:amapId/kpis/co-producer-stay', managesAmap);
  // US6: a farm reads and records its own deliveries (who gets what): its people with DELIVERIES.
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries', farm('DELIVERIES'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId', farm('DELIVERIES'));
  rule('put', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId', farm('DELIVERIES'));
  // T7: joining an AMAP (any signed-in person, for themselves) and the managers' side (requests, co-producers, leaving).
  rule('post', '/amaps/:amapId/joining-requests', () => true);
  rule('get', '/amaps/:amapId/joining-requests', managesAmap);
  // FR-08: a member (accepted co-producer) of the AMAP applies with a new farm; only the AMAP's managers read and decide.
  // Membership first: decided by Leonor on 28/12 (TP1 lets a producer apply directly; the group has to confirm).
  rule('post', '/amaps/:amapId/farm-applications', (a, req) => a.coProducerAmapIds.includes(param(req, 'amapId')));
  rule('get', '/amaps/:amapId/farm-applications', managesAmap); // the applicants' names and emails
  rule('patch', '/amaps/:amapId/farm-applications/:applicationId', managesAmap);
  rule('patch', '/amaps/:amapId/joining-requests/:requestId', managesAmap);
  rule('get', '/amaps/:amapId/co-producers', managesAmap);
  rule('patch', '/amaps/:amapId/co-producers/:coProducerId', managesAmap);
  // T7: naming AMAP managers and a farm's people and roles (personal data: reading has a rule too).
  const adminOrManages: Rule = (a, req) => a.fairAdministrator || can.manage(a, param(req, 'amapId'));
  const adminOrFarmMembers: Rule = (a, req) => a.fairAdministrator || can.farm(a, param(req, 'producerId'), 'MEMBERS');
  rule('get', '/amaps/:amapId/managers', adminOrManages);
  rule('post', '/amaps/:amapId/managers', adminOrManages);
  // T7 review: the official manager removes the managers they added (the service checks it).
  rule('delete', '/amaps/:amapId/managers/:personId', managesAmap);
  rule('get', '/producers/:producerId/members', adminOrFarmMembers);
  rule('post', '/producers/:producerId/members', adminOrFarmMembers);
  rule('put', '/producers/:producerId/members/:memberId', farm('MEMBERS'));
  rule('delete', '/producers/:producerId/members/:memberId', farm('MEMBERS'));
  rule('get', '/producers/:producerId/farm-roles', farm('MEMBERS'));
  rule('post', '/producers/:producerId/farm-roles', farm('MEMBERS'));
  rule('put', '/producers/:producerId/farm-roles/:roleId', farm('MEMBERS'));
  rule('delete', '/producers/:producerId/farm-roles/:roleId', farm('MEMBERS'));
  // T7 (FR-08): the two sides of the link between a farm and an AMAP.
  rule('delete', '/amaps/:amapId/producers/:producerId', managesAmap);
  rule('put', '/producers/:producerId/amaps/:amapId', farm('MEMBERS'));
  rule('delete', '/producers/:producerId/amaps/:amapId', farm('MEMBERS'));

  // US9 (AC5): a co-producer's exclusions are seen only by them and by the farm that delivers the basket. The co-producer
  // reads and sets those of their own subscriptions (the service answers 404 for anyone else's); the farm's people with
  // OFFER read them while defining the compositions (US8), those with DELIVERIES while delivering (US6).
  rule('get', '/subscriptions/:subscriptionId/exclusions', everCoProducer);
  rule('put', '/subscriptions/:subscriptionId/exclusions/:basketId', (a) => a.coProducerAmapIds.length > 0);
  rule('delete', '/subscriptions/:subscriptionId/exclusions/:basketId', (a) => a.coProducerAmapIds.length > 0);
  rule('get', '/producers/:producerId/period-offers/:periodOfferId/exclusions', farm('OFFER'));
  rule('get', '/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId/exclusions', farm('DELIVERIES'));

  // T8 (AC6): the notifications of an AMAP (personal data: names and emails) only for its managers. A person's own
  // (GET /me/notifications, AC4) needs only a session: the route reads those sent to the caller's email (AC5).
  rule('get', '/amaps/:amapId/notifications', managesAmap);

  // 3. Changes without a rule are refused (the public ones above excepted).
  router.use((req: Request, _res: Response, next: NextFunction) => {
    const reading = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
    if (!reading && !publicChange(req) && !req.authorised) throw forbidden();
    next();
  });

  return router;
}
