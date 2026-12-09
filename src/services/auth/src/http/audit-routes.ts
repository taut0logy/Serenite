import { randomUUID } from 'node:crypto';
import { AppError, problemResponses, requireAdmin, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { exportAudit, InvalidCursorError, listAudit } from '../application/list-audit.js';
import type { AuditStore, Clock } from '../application/ports.js';
import { auditFilterSchema, auditPageSchema, auditQuerySchema } from '../domain/audit.js';

export interface AuditDeps {
  store: AuditStore;
  clock: Clock;
}

const secured = { security: [{ bearer: [] }] };
const errors = problemResponses(400, 401, 403, 500);

export function registerAuditRoutes(app: ZodApp, deps: AuditDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireAdmin());
    r.get(
      '/v1/auth/admin/audit',
      {
        schema: {
          ...secured,
          querystring: auditQuerySchema,
          response: { 200: auditPageSchema, ...errors },
        },
      },
      async (req, reply) => {
        const { cursor, ...filter } = req.query;
        const page = await listAudit(deps.store, filter, cursor).catch((err: unknown) => {
          throw err instanceof InvalidCursorError ? new AppError('auth.invalid_cursor', 400) : err;
        });
        return reply.header('cache-control', 'no-store').send(page);
      },
    );
    r.get(
      '/v1/auth/admin/audit.csv',
      {
        schema: {
          ...secured,
          querystring: auditFilterSchema,
          response: {
            200: {
              description: 'CSV export',
              content: { 'text/csv': { schema: z.string() } },
            },
            ...errors,
          },
        },
      },
      async (req, reply) => {
        const { csv, truncated } = await exportAudit(
          { ...deps, newId: randomUUID },
          { userId: req.user!.userId, role: 'admin' },
          req.query,
          req.id,
        );
        if (truncated) void reply.header('x-truncated', 'true');
        return reply
          .header('cache-control', 'no-store')
          .header('content-disposition', 'attachment; filename="audit.csv"')
          .type('text/csv; charset=utf-8')
          .send(csv);
      },
    );
    done();
  });
}
