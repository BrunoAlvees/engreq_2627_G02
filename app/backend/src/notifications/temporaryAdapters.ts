import type { EmailMessage, EmailSender } from '../domain/notification.js';

// TEMPORARY (US2 step 5a). The producers now come from SupplyProducerDirectory (step 5b, proposal P6); the email
// is still printed until the real sender (branch `email-sender`, SMTP through Resend) is merged.

// Writes the email to the server log instead of sending it.
export class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.log(`[email] To: ${message.to}\n[email] Subject: ${message.subject}\n${message.text}\n`);
  }
}
