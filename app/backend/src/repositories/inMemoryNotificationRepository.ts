import type { Notification, NotificationRepository } from '../domain/notification.js';

// In-memory storage used by the automated tests (no database needed). T8.
export class InMemoryNotificationRepository implements NotificationRepository {
  private notifications: Notification[] = [];

  async add(n: Notification) {
    this.notifications.push({ ...n });
  }
  async listByRecipient(email: string) {
    return this.newestFirst((n) => n.recipient === email);
  }
  async listByAmap(amapId: string) {
    return this.newestFirst((n) => n.amapId === amapId);
  }
  // Newest first; two stored in the same millisecond keep the order they were stored in, newest first too.
  private newestFirst(keep: (n: Notification) => boolean) {
    return this.notifications
      .map((n, i) => ({ n, i }))
      .filter(({ n }) => keep(n))
      .sort((a, b) => b.n.createdAt.getTime() - a.n.createdAt.getTime() || b.i - a.i)
      .map(({ n }) => ({ ...n }));
  }
}
