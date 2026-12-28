import type { SubscriptionPeriod } from './subscriptionPeriod.js';

// US2, AC4: when the manager opens a period, the AMAP's active producers are told by email
// (TP1 NFR-15: email is the default channel; SRS use case FR-35: a failed channel is recorded, not fatal).

// What US2 needs to know about a producer to notify them: the US1 Producer (the farm) and its contact email,
// null when the farm has none yet (proposal P6, 09/12).
export interface ProducerContact {
  id: string;
  name: string;
  email: string | null;
  // The farm's people (FarmMember, task T6), told too (P6). The opening sends one email to the farm's contact
  // address and its people together.
  memberEmails?: string[];
}

// Every address of one farm, without repeats (an address may be both the farm's contact and one of its people).
export function addressesOf(producer: ProducerContact): string[] {
  const all = [producer.email, ...(producer.memberEmails ?? [])].filter((e): e is string => !!e?.trim());
  return [...new Set(all.map((e) => e.trim().toLowerCase()))];
}

export interface ProducerDirectory {
  // False while the producers cannot be read: opening is then refused, so that no period is opened without its
  // producers being told (code review 07/12, decision D1). The real directory (step 5b) is always ready.
  readonly ready: boolean;
  // Producers that actively supply one AMAP (SRS use case FR-35: only active members are notified; proposal P6).
  activeProducersOf(amapId: string): Promise<ProducerContact[]>;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  // T8 (AC2, AC6): what caused the email and the AMAP it belongs to, kept with the stored Notification. Optional so
  // an email without them (tests of other stories) is still sent; it is then stored as OTHER, with no AMAP.
  event?: NotificationEvent;
  amapId?: string | null;
  // The screen where the recipient sees or answers it (e.g. '/members'): the Notifier adds it to the email as a link.
  path?: string;
}

// T8: the events that notify someone (story file t8-notifications.md, table "Events proposed"; N1 to N10 = MVP,
// Q-T8-1 provisional). ACCOUNT_INVITATION is the T7 email to a person named without an account (sent before T8).
export const NOTIFICATION_EVENTS = [
  'PERIOD_OPENED', // N1: the AMAP's farms
  'OFFER_CREATED', // N2: the AMAP's co-producers
  'SUBSCRIPTION_CREATED', // N3: the co-producer and the farm
  'SUBSCRIPTION_CHANGED', // N3
  'SUBSCRIPTION_CANCELLED', // N3
  'PAYMENT_RECORDED', // N4: the co-producer
  'AMOUNTS_CALCULATED', // N5: each co-producer and farm, with their own amount
  'COMPOSITION_PUBLISHED', // N6: the basket's subscribers on that date
  'DELIVERY_CHANGED', // N7: a co-producer who received other quantities than subscribed
  'JOINING_REQUESTED', // N8: the AMAP's managers
  'JOINING_DECIDED', // N9: the person who asked
  'PASSWORD_LINK', // N10: the person who asked
  'ACCOUNT_INVITATION', // T7 AC10 to AC12
  'OTHER',
] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];

// Sends an email: SmtpEmailSender (SMTP through Resend) in production, ConsoleEmailSender when SMTP is not configured.
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
  // T8 (AC2, AC6): records that someone could not be told because they have no email address (a farm with no contact
  // email and no people). Only the Notifier stores it; the other senders do not need it.
  unreachable?(event: NotificationEvent, amapId: string | null, recipientName: string): Promise<void>;
}

export type NotificationStatus = 'SENT' | 'FAILED';
// Why an email was not sent: the farm has no contact email (P6), or sending it failed.
export type NotificationFailure = 'NO_EMAIL_ADDRESS' | 'SEND_ERROR';

// The producer's name is given too, so the manager knows whom to contact when an email failed (code review P1).
export interface NotificationResult {
  producerId: string;
  producerName: string;
  channel: 'EMAIL';
  status: NotificationStatus;
  reason?: NotificationFailure; // only when status is FAILED
}

// Text of the "period opened" email, in European Portuguese (pilot AMAP Porto, NFR-13), dates as dd/mm/yyyy (NFR-14).
// `to` is the list of the farm's addresses, comma separated (one email per farm).
export function periodOpenedEmail(
  to: ProducerContact & { email: string },
  amapName: string,
  period: SubscriptionPeriod,
): EmailMessage {
  const dates = period.deliveryDates.map((d) => `- ${d.date.toDisplay()}`).join('\n');
  return {
    to: to.email,
    subject: `${amapName}: novo período de subscrição de ${period.dates.start.toDisplay()} a ${period.dates.end.toDisplay()}`,
    text: [
      `Olá ${to.name},`,
      '',
      `A ${amapName} abriu o período de subscrição de ${period.dates.start.toDisplay()} a ${period.dates.end.toDisplay()}.`,
      '',
      'Datas de entrega:',
      dates,
      '',
      'Já pode criar a sua oferta para este período na plataforma FAIR-AMAP.',
    ].join('\n'),
    event: 'PERIOD_OPENED', // T8: stored with the AMAP (AC2, AC6)
    path: `/offer?period=${period.id}`,
    amapId: period.amapId,
  };
}

// ---- T8: every notification is stored (AC2) -------------------------------------------------------------------

// Domain model proposal (Bruno owns the model): Notification, one per recipient address and event. `recipient` is the
// email address it was sent to (lower case): a Person sees those sent to their own email (AC4, AC5); a farm's
// contact address is not a Person and is only seen by the AMAP's managers (AC6).
export interface Notification {
  id: string;
  event: NotificationEvent;
  amapId: string | null; // null for the account emails (password link, invitation)
  recipient: string; // for a FAILED NO_EMAIL_ADDRESS: the name of whom it was for (a farm), as there is no address
  subject: string;
  text: string;
  createdAt: Date;
  status: NotificationStatus;
  failure: NotificationFailure | null; // only when status is FAILED
}

// Storage port: PostgreSQL in production, memory in the tests. Lists are newest first.
export interface NotificationRepository {
  add(n: Notification): Promise<void>;
  listByRecipient(email: string): Promise<Notification[]>;
  listByAmap(amapId: string): Promise<Notification[]>;
}

export const notificationToJson = (n: Notification) => ({ ...n, createdAt: n.createdAt.toISOString() });

// Every address in an EmailMessage's `to` (US2 sends one email to all the addresses of a farm, comma separated).
export const recipientsOf = (to: string) => [...new Set(to.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean))];

// Sends a notification and never fails (AC3): a failed email is recorded by the Notifier and only logged here, so the
// action that caused it stays done (as in US2, decision of 07/12, and FR-35).
export async function notifyQuietly(email: EmailSender | undefined, message: EmailMessage): Promise<void> {
  try {
    await email?.send(message);
  } catch (e) {
    console.error(`Notification ${message.event ?? 'OTHER'} to ${message.to} not sent:`, e);
  }
}

// Money in the emails, Portuguese style (NFR-14): 12,50 €.
export const euros = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;
