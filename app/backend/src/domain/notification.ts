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
}

// Sends an email: SmtpEmailSender (SMTP through Resend) in production, ConsoleEmailSender when SMTP is not configured.
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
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
  };
}
