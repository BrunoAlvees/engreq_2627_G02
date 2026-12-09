import type { EmailMessage, EmailSender } from '../domain/notification.js';

// Writes the email to the server log instead of sending it: used in development and tests, and on a server where
// SMTP is not configured (see emailSenderFromEnv in smtpEmailSender.ts).
export class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.log(`[email] To: ${message.to}\n[email] Subject: ${message.subject}\n${message.text}\n`);
  }
}
