import nodemailer from 'nodemailer';
import type { EmailMessage, EmailSender } from '../domain/notification.js';
import { ConsoleEmailSender } from './consoleEmailSender.js';

// US2, AC4 (step 5b): real email by SMTP (TP1 NFR-15). In production the SMTP server is Resend
// (smtp.resend.com, free plan: 100 emails a day), sending from the verified domain b-host.me.
// Library: nodemailer (MIT-0, free). The password (the Resend API key) is only read from the environment,
// never written in the repository.

// The part of a nodemailer transport this sender uses, so tests can pass a fake one.
export interface MailTransport {
  sendMail(mail: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export class SmtpEmailSender implements EmailSender {
  constructor(
    private readonly transport: MailTransport,
    private readonly from: string,
  ) {}

  // A rejected send makes the caller report that producer's email as FAILED (SEND_ERROR); the period stays open.
  async send(message: EmailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, to: message.to, subject: message.subject, text: message.text });
  }
}

export interface EmailConfig {
  sender: EmailSender;
  // For the server log on start; never includes the password.
  description: string;
}

// Chooses the sender from the environment:
//   SMTP_HOST      e.g. smtp.resend.com; when empty, emails are only printed in the server log
//   SMTP_PORT      465 (TLS, default) or 587/25 (STARTTLS)
//   SMTP_USER      for Resend: resend
//   SMTP_PASSWORD  for Resend: the API key
//   EMAIL_FROM     e.g. "FAIR-AMAP <noreply@b-host.me>" (required with SMTP_HOST)
export function emailSenderFromEnv(env: NodeJS.ProcessEnv = process.env): EmailConfig {
  const host = env.SMTP_HOST?.trim();
  if (!host) {
    return { sender: new ConsoleEmailSender(), description: 'printed in the server log (SMTP_HOST not set)' };
  }
  const from = env.EMAIL_FROM?.trim();
  if (!from) throw new Error('EMAIL_FROM must be set when SMTP_HOST is set');
  const port = Number(env.SMTP_PORT?.trim() || 465);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`SMTP_PORT is not a port number: ${env.SMTP_PORT}`);
  const user = env.SMTP_USER?.trim();
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user ? { user, pass: env.SMTP_PASSWORD ?? '' } : undefined,
    // A slow or unreachable SMTP server must not keep the manager's opening request waiting for minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return { sender: new SmtpEmailSender(transport, from), description: `SMTP ${host}:${port}, from ${from}` };
}
