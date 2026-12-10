import { manageable, overrideAudit } from './access.js';
import { toOccurrenceView, type OccurrenceView } from './occurrence-view.js';
import { GroupError, type Actor, type GroupDeps, type Occurrence } from './ports.js';

const MAX_MINUTES = 180;

export function assertEditable(o: Occurrence, now: Date): void {
  if (o.startsAt <= now) throw new GroupError('occurrence.past');
  if (o.status === 'cancelled') throw new GroupError('occurrence.cancelled');
}

export async function moveOccurrence(
  deps: GroupDeps,
  actor: Actor,
  id: string,
  window: { startsAt: Date; endsAt: Date },
  requestId: string,
): Promise<OccurrenceView> {
  const { o, group } = await manageable(deps, actor, id);
  const now = deps.clock();
  assertEditable(o, now);
  const minutes = (window.endsAt.getTime() - window.startsAt.getTime()) / 60_000;
  if (minutes <= 0 || minutes > MAX_MINUTES || window.startsAt <= now) {
    throw new GroupError('request.invalid');
  }
  return toOccurrenceView(
    await deps.occurrences.reschedule(
      id,
      o.version,
      window.startsAt,
      window.endsAt,
      overrideAudit(actor, group, requestId, now, {
        action: 'occurrence.rescheduled',
        targetType: 'occurrence',
        targetId: id,
      }),
    ),
    now,
  );
}
