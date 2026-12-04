import type { Delivery, DeliveryLog } from '../application/ports.js';
import type { Tx } from './prisma.js';

export class PrismaDeliveryLog implements DeliveryLog {
  constructor(private readonly tx: Tx) {}

  async isSuppressed(to: string): Promise<boolean> {
    return (await this.tx.emailSuppression.count({ where: { address: to } })) > 0;
  }

  async sentWithin(to: string, minutes: number): Promise<number> {
    // Serializes sends to one address across replicas until this transaction ends.
    await this.tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${to}))`;
    const since = new Date(Date.now() - minutes * 60_000);
    return this.tx.emailDelivery.count({
      where: { to, status: 'sent', createdAt: { gte: since } },
    });
  }

  async record(d: Delivery): Promise<void> {
    await this.tx.emailDelivery.create({ data: d });
  }

  async suppress(to: string, reason: string): Promise<void> {
    await this.tx.emailSuppression.upsert({
      where: { address: to },
      create: { address: to, reason },
      update: {},
    });
  }
}
