import { enqueue } from '@serenite/service-kit';
import type { AdminAuditSink } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createAdminAuditSink = (db: Db): AdminAuditSink => ({
  async record(event) {
    const subject = (event.data as { actorId: string }).actorId;
    await enqueue(db, event.def, { subject, aggregateVersion: 1, data: event.data });
  },
});
