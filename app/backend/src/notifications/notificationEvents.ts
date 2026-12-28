import type { AccessRepository } from '../domain/access.js';
import type { AccountStatement, PeriodCalculation } from '../domain/accountStatement.js';
import type { CatalogueRepository } from '../domain/catalogue.js';
import type { Delivery, DeliveryLine } from '../domain/delivery.js';
import type { FarmApplication } from '../domain/farmApplication.js';
import type { JoiningRequestView } from '../domain/joiningRequest.js';
import { type EmailSender, euros, type NotificationEvent, notifyQuietly } from '../domain/notification.js';
import type { PeriodOffer } from '../domain/periodOffer.js';
import type { Subscription } from '../domain/subscription.js';
import type { Payment } from '../domain/subscriptionPayment.js';
import type { SubscriptionPeriod, SubscriptionPeriodRepository } from '../domain/subscriptionPeriod.js';
import type { Unit } from '../domain/types.js';

// T8 (AC1, AC3, AC5): the emails of the MVP events N2 to N9 (story file t8-notifications.md). The routes call one
// method after the action is done; each method sends one email per address of the people in the event's row, in
// Portuguese (pilot AMAP Porto, NFR-13; Q-T8-2 provisional: email only), and never fails (notifyQuietly, AC3).
// N1 (period opened, US2), N6 (composition published, US8) and N10 (password link, T7) are sent by their own stories
// with the same Notifier. Only the people of the row get the email (AC5): the co-producer of that subscription, the
// farm of that offer, the managers of that AMAP.

const SUBSCRIPTION_SUBJECT = { SUBSCRIPTION_CREATED: 'registada', SUBSCRIPTION_CHANGED: 'alterada', SUBSCRIPTION_CANCELLED: 'cancelada' } as const;
const PAYMENT_METHOD_PT = { STRIPE: 'cartão ou Multibanco', CASH: 'dinheiro', MB_WAY: 'MB WAY', BANK_TRANSFER: 'transferência bancária' } as const;
const FOOTER = 'Pode ver os detalhes na plataforma FAIR-AMAP.';

export class NotificationEvents {
  constructor(
    private readonly email: EmailSender,
    private readonly people: Pick<AccessRepository, 'findPerson' | 'findCoProducerById' | 'listCoProducers' | 'listAmapManagers' | 'listFarmMembers'>,
    private readonly catalogue: Pick<CatalogueRepository, 'findProducer'>,
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod' | 'findAmap'>,
  ) {}

  // N2 (FR-35 "new offers"; provisional reading of "a period is opened and has offers to subscribe"): offers only
  // exist after the opening (US3 AC6), so the AMAP's current co-producers are told when a farm creates its offer.
  async offerCreated(offer: PeriodOffer): Promise<void> {
    await this.quietly(async () => {
      const found = await this.period(offer.periodId);
      if (!found) return; // a period of another set of repositories (tests of other stories)
      const { period, amapName } = found;
      const farm = await this.farmName(offer.producerId);
      const coProducers = (await this.people.listCoProducers(period.amapId)).filter((c) => !c.leftOn);
      for (const c of coProducers) {
        await this.send('OFFER_CREATED', period.amapId, c.email, `${amapName}: nova oferta de ${farm}`, [
          `Olá ${c.name},`,
          '',
          `${farm} publicou a sua oferta para o período de subscrição ${dates(period)} da ${amapName}.`,
          period.subscriptionDeadline ? `Pode subscrever até ${period.subscriptionDeadline.toDisplay()}.` : 'Já pode subscrever.',
          '',
          FOOTER,
        ], '/coproducer');
      }
    });
  }

  // N3 (FR-18): the co-producer and the farm are told when a subscription is made, changed or cancelled.
  async subscription(event: keyof typeof SUBSCRIPTION_SUBJECT, s: Subscription): Promise<void> {
    await this.quietly(async () => {
      const found = await this.period(s.periodId);
      if (!found) return; // a period of another set of repositories (tests of other stories)
      const { period, amapName } = found;
      const farm = await this.farmName(s.producerId);
      const what = SUBSCRIPTION_SUBJECT[event];
      const subject = `${amapName}: subscrição ${what} (${s.coProducer.name}, ${farm})`;
      const body = (name: string) => [
        `Olá ${name},`,
        '',
        `A subscrição de ${s.coProducer.name} à oferta de ${farm} no período ${dates(period)} da ${amapName} foi ${what}.`,
        '',
        FOOTER,
      ];
      await this.toEach(event, period.amapId, [await this.coProducerEmail(s.coProducer.id)], s.coProducer.name, subject, body(s.coProducer.name), '/coproducer/mine');
      await this.toEach(event, period.amapId, await this.farmAddresses(s.producerId), farm, subject, body(farm), '/deliveries');
    });
  }

  // N4 (FR-33): the co-producer is told when a payment of their subscription is recorded (by the AMAP management or
  // confirmed by Stripe).
  async paymentRecorded(s: Subscription, p: Payment): Promise<void> {
    await this.quietly(async () => {
      const found = await this.period(s.periodId);
      if (!found) return; // a period of another set of repositories (tests of other stories)
      const { period, amapName } = found;
      const farm = await this.farmName(s.producerId);
      const state = p.status === 'PENDING' ? 'fica a aguardar o pagamento da referência Multibanco' : 'está registado';
      const to = [await this.coProducerEmail(s.coProducer.id)];
      await this.toEach('PAYMENT_RECORDED', period.amapId, to, s.coProducer.name, `${amapName}: pagamento de ${euros(p.amount.cents)} registado`, [
        `Olá ${s.coProducer.name},`,
        '',
        `O pagamento de ${euros(p.amount.cents)} (${PAYMENT_METHOD_PT[p.method]}) da sua subscrição de ${farm} no período ${dates(period)} ${state}.`,
        '',
        FOOTER,
      ], '/coproducer/mine');
    });
  }

  // N5 (FR-31): when the amounts of a period are calculated (US5), each co-producer and farm gets their own amount
  // and balance. The AMAP's own statement (US5 Sprint 2) is not sent: its managers see it on the screen.
  async amountsCalculated(calculation: PeriodCalculation): Promise<void> {
    await this.quietly(async () => {
      const found = await this.period(calculation.periodId);
      if (!found) return; // a period of another set of repositories (tests of other stories)
      const { period, amapName } = found;
      for (const st of calculation.statements) {
        if (st.holder.kind === 'AMAP') continue;
        const addresses = st.holder.kind === 'CO_PRODUCER' ? [await this.coProducerEmail(st.holder.id)] : await this.farmAddresses(st.holder.id);
        const subject = `${amapName}: valores do período ${dates(period)}`;
        await this.toEach('AMOUNTS_CALCULATED', period.amapId, addresses, st.holder.name, subject, statementText(st, amapName, period),
          st.holder.kind === 'CO_PRODUCER' ? '/coproducer/mine' : undefined); // farms have no accounts screen yet (B-08)
      }
    });
  }

  // N7 (FR-35 "missing items", B-10): each co-producer who received quantities different from those subscribed is
  // told what changed on that delivery. `before`: the delivery as it was, so recording it again tells only the lines
  // whose delivered quantity changed this time.
  async deliveryRecorded(d: Delivery, before?: Delivery): Promise<void> {
    await this.quietly(async () => {
      const amapName = (await this.periods.findAmap(d.period.amapId))?.name ?? '';
      const farm = await this.farmName(d.producerId);
      const changed = new Map<string, { name: string; lines: string[] }>();
      for (const l of d.lines) {
        const same = (b: DeliveryLine) => b.subscriptionId === l.subscriptionId && b.offerKind === l.offerKind && b.offerId === l.offerId;
        const was = before?.lines.find(same)?.deliveredQuantity ?? null;
        if (l.deliveredQuantity === null || l.deliveredQuantity === was) continue; // nothing new: already told
        const differs = l.deliveredQuantity !== l.subscribedQuantity;
        // a line put back to the subscribed quantity is told only to whoever was told it differed (a correction)
        if (!differs && (was === null || was === l.subscribedQuantity)) continue;
        const entry = changed.get(l.coProducer.id) ?? { name: l.coProducer.name, lines: [] };
        entry.lines.push(`- ${itemName(l)}: subscrito ${l.subscribedQuantity}, entregue ${l.deliveredQuantity}${differs ? '' : ' (corrigido)'}`);
        changed.set(l.coProducer.id, entry);
      }
      const day = d.deliveryDate.date.toDisplay();
      for (const [coProducerId, { name, lines }] of changed) {
        const to = [await this.coProducerEmail(coProducerId)];
        await this.toEach('DELIVERY_CHANGED', d.period.amapId, to, name, `${farm}: alterações na entrega de ${day}`, [
          `Olá ${name},`,
          '',
          `Na entrega de ${day}, ${farm} entregou quantidades diferentes das subscritas:`,
          ...lines,
          '',
          `As alterações não mudam o valor a pagar (${amapName}).`,
        ], '/coproducer/mine');
      }
    });
  }

  // N8 (FR-03): the AMAP's managers are told of a new joining request.
  async joiningRequested(r: JoiningRequestView): Promise<void> {
    await this.quietly(async () => {
      for (const manager of await this.people.listAmapManagers(r.amap.id)) {
        await this.send('JOINING_REQUESTED', r.amap.id, manager.email, `${r.amap.name}: novo pedido de adesão de ${r.person.name}`, [
          `Olá ${manager.name},`,
          '',
          `${r.person.name} (${r.person.email}) pediu para aderir à ${r.amap.name} e aceitou as suas regras.`,
          'Pode aprovar ou recusar o pedido na plataforma FAIR-AMAP, em "Pedidos de adesão".',
        ], '/members');
      }
    });
  }

  // N9 (FR-03): the person is told whether their joining request was approved or rejected.
  async joiningDecided(r: JoiningRequestView): Promise<void> {
    await this.quietly(async () => {
      const approved = r.status === 'APPROVED';
      await this.send('JOINING_DECIDED', r.amap.id, r.person.email, `${r.amap.name}: pedido de adesão ${approved ? 'aprovado' : 'recusado'}`, [
        `Olá ${r.person.name},`,
        '',
        approved
          ? `O seu pedido de adesão à ${r.amap.name} foi aprovado. Já é coprodutor(a) e pode subscrever as ofertas dos períodos abertos.`
          : `O seu pedido de adesão à ${r.amap.name} foi recusado. Para saber mais, contacte a gestão da AMAP.`,
      ], approved ? '/coproducer' : '/join');
    });
  }

  // FR-08: the AMAP's managers are told a new farm asks to supply it (a joining request, as N8).
  async farmApplied(a: FarmApplication): Promise<void> {
    await this.quietly(async () => {
      const amapName = (await this.periods.findAmap(a.amapId))?.name ?? '';
      const person = await this.people.findPerson(a.personId);
      for (const manager of await this.people.listAmapManagers(a.amapId)) {
        await this.send('JOINING_REQUESTED', a.amapId, manager.email, `${amapName}: a quinta ${a.farmName} quer fornecer a AMAP`, [
          `Olá ${manager.name},`,
          '',
          `${person?.name ?? ''} candidatou a quinta ${a.farmName} a fornecer a ${amapName}.`,
          'Pode aceitar ou recusar a candidatura na plataforma FAIR-AMAP, em "Quintas".',
        ], '/farms');
      }
    });
  }

  // FR-08: the applicant is told the answer to the application of a new farm.
  async farmApplicationDecided(a: FarmApplication): Promise<void> {
    await this.quietly(async () => {
      const amapName = (await this.periods.findAmap(a.amapId))?.name ?? '';
      const person = await this.people.findPerson(a.personId);
      if (!person) return;
      const approved = a.status === 'APPROVED';
      const subject = `${amapName}: candidatura da quinta ${a.farmName} ${approved ? 'aprovada' : 'recusada'}`;
      await this.send('JOINING_DECIDED', a.amapId, person.email, subject, [
        `Olá ${person.name},`,
        '',
        approved
          ? `A candidatura foi aprovada: a quinta ${a.farmName} já fornece a ${amapName}. Já pode criar o catálogo e a oferta.`
          : `A candidatura da quinta ${a.farmName} à ${amapName} foi recusada. Para saber mais, contacte a gestão da AMAP.`,
      ], approved ? '/' : '/join');
    });
  }

  // FR-08: the farm is told whether its application was approved.
  async farmDecided(amapId: string, producerId: string, approved: boolean): Promise<void> {
    await this.quietly(async () => {
      const amapName = (await this.periods.findAmap(amapId))?.name ?? '';
      const farm = await this.farmName(producerId);
      const subject = `${amapName}: candidatura da quinta ${farm} ${approved ? 'aprovada' : 'recusada'}`;
      await this.toEach('JOINING_DECIDED', amapId, await this.farmAddresses(producerId), farm, subject, [
        `Olá ${farm},`,
        '',
        approved
          ? `A candidatura foi aprovada: a quinta já fornece a ${amapName} e pode fazer a oferta nos períodos abertos.`
          : `A candidatura à ${amapName} foi recusada. Para saber mais, contacte a gestão da AMAP.`,
      ], approved ? '/' : '/farm-amaps');
    });
  }

  private async send(event: NotificationEvent, amapId: string, to: string, subject: string, lines: string[], path?: string) {
    await notifyQuietly(this.email, { to, subject, text: lines.join('\n'), event, amapId, path });
  }

  // One email per address of one recipient (a co-producer, or a farm and its people); with no address at all, the
  // Notifier stores that they could not be told (AC2, AC6).
  private async toEach(event: NotificationEvent, amapId: string, addresses: (string | undefined)[], name: string, subject: string, lines: string[], path?: string) {
    const valid = addresses.filter((a): a is string => !!a);
    if (valid.length === 0) await this.email.unreachable?.(event, amapId, name);
    for (const address of valid) await this.send(event, amapId, address, subject, lines, path);
  }

  // Reading the people to notify may fail too (database down): that must not undo the action (AC3).
  private async quietly(work: () => Promise<void>) {
    try {
      await work();
    } catch (e) {
      console.error('Notifications not sent:', e);
    }
  }

  private async period(id: string): Promise<{ period: SubscriptionPeriod; amapName: string } | undefined> {
    const period = await this.periods.findPeriod(id);
    return period && { period, amapName: (await this.periods.findAmap(period.amapId))?.name ?? '' };
  }

  private async farmName(producerId: string) {
    return (await this.catalogue.findProducer(producerId))?.name ?? '';
  }

  private async coProducerEmail(coProducerId: string): Promise<string | undefined> {
    const c = await this.people.findCoProducerById(coProducerId);
    return c && (await this.people.findPerson(c.personId))?.email;
  }

  // A farm's addresses: its contact email and its people's (as US2, proposal P6), without repeats.
  private async farmAddresses(producerId: string): Promise<string[]> {
    const all = [(await this.catalogue.findProducer(producerId))?.email];
    for (const m of await this.people.listFarmMembers(producerId)) all.push((await this.people.findPerson(m.personId))?.email);
    return [...new Set(all.filter((e): e is string => !!e?.trim()).map((e) => e.trim().toLowerCase()))];
  }
}

// N7: the item with its content, so a quantity is never shown without its unit: "Ovos (1 dúzia(s))", or a basket.
const UNIT_PT: Record<Unit, string> = { KG: 'kg', G: 'g', L: 'L', ML: 'mL', UNIT: 'un.', DOZEN: 'dúzia(s)', BUNCH: 'molho(s)' };
const itemName = (l: DeliveryLine) =>
  l.packaging ? `${l.name} (${String(l.packaging.amount).replace('.', ',')} ${UNIT_PT[l.packaging.unit]})` : `${l.name} (cabaz)`;

const dates = (p: SubscriptionPeriod) => `de ${p.dates.start.toDisplay()} a ${p.dates.end.toDisplay()}`;

// N5: one holder's statement (US5), in the words of the account screens. A positive balance is still owed: by the
// co-producer to pay, or to the farm to receive.
function statementText(st: AccountStatement, amapName: string, period: SubscriptionPeriod): string[] {
  const coProducer = st.holder.kind === 'CO_PRODUCER';
  return [
    `Olá ${st.holder.name},`,
    '',
    `A ${amapName} calculou os valores do período de subscrição ${dates(period)}:`,
    `- Saldo anterior: ${euros(st.previousBalance.cents)}`,
    `- ${coProducer ? 'Valor a pagar' : 'Valor a receber'} no período: ${euros(st.periodAmount.cents)}`,
    `- Pagamentos: ${euros(st.payments.cents)}`,
    `- ${coProducer ? 'Ainda por pagar' : 'Ainda por receber'} (saldo): ${euros(st.balance.cents)}`,
    '',
    FOOTER,
  ];
}
