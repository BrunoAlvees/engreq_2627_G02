import type { EmailMessage, EmailSender, ProducerContact, ProducerDirectory } from '../domain/notification.js';

// TEMPORARY (US2 step 5a). Replaced in step 5b, see the US2 story file:
// - producers: read from the Producer table once US1 (Leonor) is in main and proposal P6 is agreed;
// - email: a real sender once the group chooses the email technology (decision D5).

// No producers are known yet: `ready` is false, so the service refuses to open a period (code review, D1).
export class NoProducersYet implements ProducerDirectory {
  readonly ready = false;
  async activeProducersOf(amapId: string): Promise<ProducerContact[]> {
    console.warn(`[US2] No producer list yet (needs US1): nobody notified for AMAP ${amapId}`);
    return [];
  }
}

// Writes the email to the server log instead of sending it.
export class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.log(`[email] To: ${message.to}\n[email] Subject: ${message.subject}\n${message.text}\n`);
  }
}
