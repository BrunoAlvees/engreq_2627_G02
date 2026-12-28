import { describe, expect, it } from 'vitest';
import type { EmailMessage } from '../src/domain/notification.js';
import { Notifier } from '../src/domain/notifier.js';
import { InMemoryNotificationRepository } from '../src/repositories/inMemoryNotificationRepository.js';

// Every email that asks for something says where to do it, and the stored copy keeps the same link for the app.
describe('T8: emails link to the screen', () => {
  const send = async (message: Partial<EmailMessage>) => {
    const sent: EmailMessage[] = [];
    const notifier = new Notifier({ send: async (m) => void sent.push(m) }, new InMemoryNotificationRepository(), 'https://fairamap.test');
    await notifier.send({ to: 'rita@example.org', subject: 's', text: 'Olá', ...message });
    return { sent: sent[0].text, stored: (await notifier.mine('rita@example.org'))[0].text };
  };

  it('adds the address of the screen, in the AMAP of the email', async () => {
    const { sent, stored } = await send({ path: '/members', amapId: 'porto', event: 'JOINING_REQUESTED' });
    expect(sent).toBe('Olá\n\nAbrir na plataforma: https://fairamap.test/members?amap=porto');
    expect(stored).toBe(sent);
  });

  it('keeps what the path already says', async () => {
    const { sent } = await send({ path: '/offer?period=p1', amapId: 'porto' });
    expect(sent).toContain('https://fairamap.test/offer?period=p1&amap=porto');
  });

  it('adds nothing to an email without a screen', async () => {
    expect((await send({})).sent).toBe('Olá');
  });
});
