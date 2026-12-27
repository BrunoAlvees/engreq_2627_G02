import type { PrismaClient } from '@prisma/client';
import type { Notification, NotificationRepository } from '../domain/notification.js';

// PostgreSQL storage of the notifications (T8, AC2).
export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(n: Notification) {
    await this.db.notification.create({ data: n });
  }
  async listByRecipient(email: string) {
    return (await this.db.notification.findMany({ where: { recipient: email }, orderBy: [{ createdAt: 'desc' }, { seq: 'desc' }] })).map(toDomain);
  }
  async listByAmap(amapId: string) {
    return (await this.db.notification.findMany({ where: { amapId }, orderBy: [{ createdAt: 'desc' }, { seq: 'desc' }] })).map(toDomain);
  }
}

// The Prisma enums have the same values as the domain types.
const toDomain = (r: Notification & { seq: number }): Notification => ({
  id: r.id, event: r.event, amapId: r.amapId, recipient: r.recipient, subject: r.subject, text: r.text,
  createdAt: r.createdAt, status: r.status, failure: r.failure,
});
