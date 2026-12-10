import { Router } from 'express';
import type { Actor } from '../domain/access.js';
import { type Subscription, type SubscriptionService, subscriptionToJson } from '../domain/subscription.js';
import type { CalendarDate } from '../domain/calendarDate.js';
import type { Payment, PaymentService, PaymentSummary } from '../domain/subscriptionPayment.js';

// US4 REST API. Who may call each route: src/access/policy.ts (co-producers of the period's AMAP, own subscriptions).
// appUrl: the address the browser comes back to from Stripe (APP_URL in production; otherwise this request's host).
export function subscriptionRouter(service: SubscriptionService, payments?: PaymentService, appUrl?: string): Router {
  const router = Router();
  const day = (d: CalendarDate | null) => d?.toString() ?? null;
  const summaryJson = (p: PaymentSummary) => ({
    ...p,
    nextDueDate: day(p.nextDueDate),
    plan: p.plan.map((i) => ({ ...i, dueDate: day(i.dueDate) })),
  });
  const paymentJson = (p: Payment) => ({
    id: p.id, subscriptionId: p.subscriptionId, amount: p.amount, method: p.method, status: p.status, paidAt: p.paidAt.toISOString(),
  });
  const withPayment = async (s: Subscription) => ({
    ...subscriptionToJson(await service.priced(s)),
    ...(payments && { payment: { ...summaryJson(await payments.summary(s)), cardPayments: payments.ready } }),
  });
  const personId = (actor: Actor | undefined) => actor?.personId ?? '';

  // AC1: the producers' offers of a period, to subscribe to.
  router.get('/subscription-periods/:id/period-offers', async (req, res) => {
    const { period, offers } = await service.listOffers(req.params.id);
    res.json({
      periodId: period.id,
      status: period.status,
      subscriptionDeadline: period.subscriptionDeadline?.toString() ?? null,
      deliveryDates: period.deliveryDates.map((d) => ({ id: d.id, date: d.date.toString() })),
      offers,
    });
  });

  // AC6: my subscriptions in this period, with their value.
  router.get('/subscription-periods/:id/my-subscriptions', async (req, res) => {
    const mine = await service.mine(personId(req.actor), req.params.id);
    res.json(await Promise.all(mine.map(withPayment)));
  });

  // AC2 to AC5: subscribe to one producer's offer.
  router.post('/subscription-periods/:id/subscriptions', async (req, res) => {
    const s = await service.subscribe(personId(req.actor), req.params.id, req.body ?? {});
    res.status(201).location(`/api/subscriptions/${s.id}`).json(subscriptionToJson(await service.priced(s)));
  });

  // AC7: change or cancel it until its first delivery.
  router.put('/subscriptions/:subscriptionId', async (req, res) => {
    const s = await service.change(personId(req.actor), req.params.subscriptionId, req.body ?? {});
    res.json(subscriptionToJson(await service.priced(s)));
  });
  router.delete('/subscriptions/:subscriptionId', async (req, res) => {
    await service.cancel(personId(req.actor), req.params.subscriptionId);
    res.status(204).end();
  });

  // Phase 2: pay the amount due now by card (Stripe Checkout, test mode). 201 with the page to go to.
  router.post('/subscriptions/:subscriptionId/checkout', async (req, res) => {
    if (!payments) throw new Error('payments are not wired');
    const base = appUrl ?? `${req.protocol}://${req.get('host')}`;
    res.status(201).json(await payments.checkout(personId(req.actor), req.params.subscriptionId, base, req.body?.scope ?? 'NEXT'));
  });
  // Back from Stripe: record the payment once Stripe confirms it (idempotent for the same checkout session).
  router.post('/subscriptions/:subscriptionId/payments', async (req, res) => {
    if (!payments) throw new Error('payments are not wired');
    const p = await payments.confirm(personId(req.actor), req.params.subscriptionId, req.body?.checkoutSessionId);
    res.status(201).json(paymentJson(p));
  });

  // AMAP management: every subscription of the period with its payment plan, what is late and the payments made.
  router.get('/subscription-periods/:id/subscriptions', async (req, res) => {
    if (!payments) throw new Error('payments are not wired');
    const list = await service.inPeriod(req.params.id);
    res.json(
      await Promise.all(
        list.map(async (s) => ({
          ...(await withPayment(s)),
          producer: { id: s.producerId, name: await service.producerName(s.producerId) },
          payments: (await payments.listPayments(s.id)).map(paymentJson),
        })),
      ),
    );
  });
  // AMAP management: record a payment made to the farm outside the app (cash, MB WAY to the farmer, transfer).
  router.post('/subscription-periods/:id/subscriptions/:subscriptionId/payments', async (req, res) => {
    if (!payments) throw new Error('payments are not wired');
    const s = await service.ofPeriod(req.params.id, req.params.subscriptionId);
    res.status(201).json(paymentJson(await payments.record(s, req.body ?? {})));
  });

  return router;
}
