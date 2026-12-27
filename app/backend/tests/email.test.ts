import { describe, expect, it } from 'vitest';
import { ConsoleEmailSender } from '../src/notifications/consoleEmailSender.js';
import { SupplyProducerDirectory } from '../src/notifications/supplyProducerDirectory.js';
import { emailSenderFromEnv, type MailTransport, SmtpEmailSender } from '../src/notifications/smtpEmailSender.js';

// US2, AC4 (step 5b): the real email sender. The opening itself (one email per active producer, a failure reported
// and the period still open) is tested in subscriptionPeriod.test.ts with a fake sender.

class FakeTransport implements MailTransport {
  sent: Parameters<MailTransport['sendMail']>[0][] = [];
  constructor(private readonly failFor: string[] = []) {}
  async sendMail(mail: Parameters<MailTransport['sendMail']>[0]) {
    if (this.failFor.includes(mail.to)) throw new Error('550 mailbox unavailable');
    this.sent.push(mail);
    return { messageId: 'x' };
  }
}

describe('AC4: email by SMTP (Resend)', () => {
  it('sends the message from the configured address', async () => {
    const transport = new FakeTransport();
    const sender = new SmtpEmailSender(transport, 'FAIR-AMAP <noreply@b-host.me>');
    await sender.send({ to: 'quinta@example.pt', subject: 'Período aberto', text: 'Olá' });
    expect(transport.sent).toEqual([
      { from: 'FAIR-AMAP <noreply@b-host.me>', to: 'quinta@example.pt', subject: 'Período aberto', text: 'Olá' },
    ]);
  });

  it('a refused email is an error for the caller, who reports it as FAILED', async () => {
    const sender = new SmtpEmailSender(new FakeTransport(['bad@example.pt']), 'noreply@b-host.me');
    await expect(sender.send({ to: 'bad@example.pt', subject: 's', text: 't' })).rejects.toThrow('550');
  });
});

describe('AC4: choosing the sender from the environment', () => {
  it('without SMTP_HOST the email is only printed in the server log', () => {
    const config = emailSenderFromEnv({});
    expect(config.sender).toBeInstanceOf(ConsoleEmailSender);
  });

  it('with SMTP_HOST it sends by SMTP, and the description never shows the password', () => {
    const config = emailSenderFromEnv({
      SMTP_HOST: 'smtp.resend.com',
      SMTP_USER: 'resend',
      SMTP_PASSWORD: 'not-a-real-key',
      EMAIL_FROM: 'FAIR-AMAP <noreply@b-host.me>',
    });
    expect(config.sender).toBeInstanceOf(SmtpEmailSender);
    expect(config.description).toBe('SMTP smtp.resend.com:465, from FAIR-AMAP <noreply@b-host.me>');
    expect(config.description).not.toContain('not-a-real-key');
  });

  it('SMTP_HOST without EMAIL_FROM, or a wrong port, stops the server at start', () => {
    expect(() => emailSenderFromEnv({ SMTP_HOST: 'smtp.resend.com' })).toThrow('EMAIL_FROM');
    expect(() => emailSenderFromEnv({ SMTP_HOST: 'h', EMAIL_FROM: 'a@b.pt', SMTP_PORT: 'abc' })).toThrow('SMTP_PORT');
  });
});

describe("AC4 / P6: whom the opening email goes to", () => {
  it("each active supplier, with the farm's contact email and its people's emails", async () => {
    const supplies = {
      listByAmap: async () => [
        { amapId: 'a', producerId: 'bio', status: 'ACTIVE', application: null },
        { amapId: 'a', producerId: 'old', status: 'INACTIVE', application: null },
      ],
    };
    const catalogue = {
      findProducer: async (id: string) => ({ id, name: id === 'bio' ? 'BioGoods' : 'Old farm', email: 'bio@example.org' }),
    };
    const people = {
      listFarmMembers: async () => [{ id: 'm1', personId: 'sofia', producerId: 'bio', roleIds: [] }],
      findPerson: async (id: string) => ({ id, name: 'Sofia', email: 'sofia@example.org', passwordHash: '' }),
    };
    const directory = new SupplyProducerDirectory(supplies as never, catalogue as never, people as never);
    expect(await directory.activeProducersOf('a')).toEqual([
      { id: 'bio', name: 'BioGoods', email: 'bio@example.org', memberEmails: ['sofia@example.org'] },
    ]);
  });
});
