import { ProfileAdminAction } from '@serenite/contracts';
import {
  pending,
  type AdminAuditSink,
  type AssessmentReader,
  type BandRow,
  type Clock,
  type FacilitatesCheck,
} from './ports.js';

export interface FacilitatorHistoryDeps {
  reader: Pick<AssessmentReader, 'bands'>;
  facilitates: FacilitatesCheck;
  audit: AdminAuditSink;
  clock: Clock;
}

export class NotFacilitatedError extends Error {
  constructor() {
    super('not facilitated');
    this.name = 'NotFacilitatedError';
  }
}

export async function facilitatorHistory(
  deps: FacilitatorHistoryDeps,
  actor: { userId: string; roles: readonly string[] },
  memberId: string,
  requestId: string,
): Promise<BandRow[]> {
  if (!(await deps.facilitates.facilitates(actor.userId, memberId))) {
    throw new NotFacilitatedError();
  }
  const rows = await deps.reader.bands(memberId);
  await deps.audit.record(
    pending(ProfileAdminAction, {
      actorId: actor.userId,
      actorRole: actor.roles.includes('admin') ? 'admin' : 'facilitator',
      action: 'assessment.history.viewed',
      targetType: 'user',
      targetId: memberId,
      requestId,
      at: deps.clock().toISOString(),
    }),
  );
  return rows;
}
