import { AnalyticsAdminAction, RETRYABLE_SUBJECTS } from '@serenite/contracts';
import { AnalyticsError, type Auditor, type DlqMessage, type DlqPort } from './dlq-ports.js';
import { pending } from './ports.js';

export const PAGE = 50;

export interface AdminCtx {
  actorId: string;
  requestId: string;
}

const decode = (data: Uint8Array): Record<string, unknown> | null => {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(data));
    return typeof v === 'object' && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

export const failedEventView = (m: DlqMessage, now: Date) => {
  const body = decode(m.data);
  return {
    seq: m.seq,
    service: m.durable.split('-')[0] ?? '',
    consumer: m.durable,
    type: m.originalSubject ?? '',
    subjectId: str(body?.['subject'], 100),
    error: m.reason,
    ageSeconds: Math.max(0, Math.floor((now.getTime() - m.time.getTime()) / 1000)),
    attempts: m.attempts,
    keys: Object.keys(body ?? {}).slice(0, 20),
  };
};

export const listFailed = async (dlq: DlqPort, after: number, now: Date) =>
  (await dlq.list(after, PAGE)).map((m) => failedEventView(m, now));

const audit = (ctx: AdminCtx, action: string, seq: number, reason: string, at: Date) =>
  pending(AnalyticsAdminAction, {
    subject: String(seq),
    aggregateVersion: at.getTime(),
    data: {
      actorId: ctx.actorId,
      actorRole: 'admin',
      action,
      targetType: 'dlq_message',
      targetId: String(seq),
      reason,
      requestId: ctx.requestId,
      at: at.toISOString(),
    },
  });

const load = async (dlq: DlqPort, seq: number): Promise<DlqMessage> => {
  const m = await dlq.get(seq);
  if (!m) throw new AnalyticsError('analytics.dlq_not_found');
  return m;
};

export const retryFailed = async (
  deps: { dlq: DlqPort; audit: Auditor; now: () => Date },
  ctx: AdminCtx,
  seq: number,
  reason: string,
): Promise<void> => {
  const { dlq } = deps;
  const m = await load(dlq, seq);
  const id = decode(m.data)?.['id'];
  if (typeof id !== 'string' || !m.originalSubject || !RETRYABLE_SUBJECTS.has(m.originalSubject)) {
    throw new AnalyticsError('analytics.dlq_unretryable');
  }
  const subject = m.originalSubject;
  await deps.audit.run(audit(ctx, 'dlq.retried', seq, reason, deps.now()), async () => {
    if (!(await dlq.republish({ subject, id, data: m.data }))) {
      throw new AnalyticsError('analytics.dlq_retry_too_soon');
    }
    await dlq.remove(seq);
  });
};

export const discardFailed = async (
  deps: { dlq: DlqPort; audit: Auditor; now: () => Date },
  ctx: AdminCtx,
  seq: number,
  reason: string,
): Promise<void> => {
  await load(deps.dlq, seq);
  await deps.audit.run(audit(ctx, 'dlq.discarded', seq, reason, deps.now()), () =>
    deps.dlq.remove(seq),
  );
};
