import type { SubscriptionPeriod } from './subscriptionPeriod.js';

// US2, AC4: when the manager opens a period, the AMAP's active producers are told by email
// (TP1 NFR-15: email is the default channel; SRS use case FR-35: a failed channel is recorded, not fatal).

// What US2 needs to know about a producer to notify them. The Producer class comes from US1 (Leonor); its email
// and its AMAPs wait for Bruno's answer on the domain model (US2 story file, step 5b and proposal P6).
export interface ProducerContact {
  id: string;
  name: string;
  email: string;
}

export interface ProducerDirectory {
  // False while the producers cannot be read yet (temporary adapter until step 5b): opening is then refused,
  // so that no period is opened without its producers being told (code review 07/12, decision D1).
  readonly ready: boolean;
  // Active producers of one AMAP (SRS use case FR-35: only active members are notified).
  activeProducersOf(amapId: string): Promise<ProducerContact[]>;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

// Sends an email; the technology (e.g. Nodemailer + a local mail catcher) is still to decide (step 5b).
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export type NotificationStatus = 'SENT' | 'FAILED';

// The producer's name is given too, so the manager knows whom to contact when an email failed (code review P1).
export interface NotificationResult {
  producerId: string;
  producerName: string;
  channel: 'EMAIL';
  status: NotificationStatus;
}

// Text of the "period opened" email, in European Portuguese (pilot AMAP Porto, NFR-13), dates as dd/mm/yyyy (NFR-14).
export function periodOpenedEmail(to: ProducerContact, amapName: string, period: SubscriptionPeriod): EmailMessage {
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
