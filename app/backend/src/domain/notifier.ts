import { randomUUID } from 'node:crypto';
import {
  type EmailMessage,
  type EmailSender,
  type Notification,
  type NotificationFailure,
  type NotificationRepository,
  type NotificationEvent,
  type NotificationStatus,
  recipientsOf,
} from './notification.js';

const SECRET_LINKS: NotificationEvent[] = ['PASSWORD_LINK', 'ACCOUNT_INVITATION'];

// T8 (AC2, AC3): the one EmailSender every story uses. It sends through the real sender (SMTP in production, the
// console in development and tests) and stores one Notification per address with its result, sent or failed.
// A failed send is stored and then thrown again, so a caller that reports the result (US2, US8) still sees it; the new
// events of T8 call it through notifyQuietly, which never fails. A failure to store is only logged: storing the
// notification must not undo the action either (AC3).
export class Notifier implements EmailSender {
  constructor(
    private readonly sender: EmailSender,
    private readonly repo: NotificationRepository,
    // Where the application is, for the links in the emails.
    private readonly appUrl = 'http://localhost:5173',
  ) {}

  async send(original: EmailMessage): Promise<void> {
    const message = this.withLink(original);
    try {
      await this.sender.send(message);
    } catch (e) {
      await this.store(message, 'FAILED', 'SEND_ERROR');
      throw e;
    }
    await this.store(message, 'SENT', null);
  }

  // AC2, AC6: someone the event concerns has no email address: stored as FAILED (NO_EMAIL_ADDRESS), nothing sent.
  async unreachable(event: NotificationEvent, amapId: string | null, recipientName: string): Promise<void> {
    await this.add({ event, amapId, recipient: recipientName, subject: '', text: '', status: 'FAILED', failure: 'NO_EMAIL_ADDRESS' });
  }

  // AC4, AC5: the notifications sent to one person's email, newest first.
  async mine(email: string): Promise<Notification[]> {
    return this.repo.listByRecipient(email.trim().toLowerCase());
  }

  // AC6: the notifications of one AMAP, newest first, for its managers (the screen shows which failed).
  async ofAmap(amapId: string): Promise<Notification[]> {
    return this.repo.listByAmap(amapId);
  }

  // One line with the address of the recipient's screen, in the AMAP the email is about. The app reads this same line
  // to offer the link in the list of notifications.
  private withLink(message: EmailMessage): EmailMessage {
    if (!message.path) return message;
    const url = new URL(message.path, this.appUrl);
    if (message.amapId) url.searchParams.set('amap', message.amapId);
    return { ...message, text: `${message.text}\n\nAbrir na plataforma: ${url.href}` };
  }

  private async store(message: EmailMessage, status: NotificationStatus, failure: NotificationFailure | null) {
    const event = message.event ?? 'OTHER';
    // The password links (T7) are kept only as a SHA-256 of their token: the stored copy of the email has no link, so
    // reading the notifications (or the table) never gives a way into an account (code review).
    const text = SECRET_LINKS.includes(event) ? message.text.replace(/https?:\/\/\S+/g, '[link]') : message.text;
    for (const recipient of recipientsOf(message.to)) {
      await this.add({ event, amapId: message.amapId ?? null, recipient, subject: message.subject, text, status, failure });
    }
  }

  private async add(n: Omit<Notification, 'id' | 'createdAt'>) {
    try {
      await this.repo.add({ ...n, id: randomUUID(), createdAt: new Date() });
    } catch (e) {
      console.error(`Notification to ${n.recipient} not stored:`, e);
    }
  }
}
