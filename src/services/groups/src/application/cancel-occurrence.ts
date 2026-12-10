import { manageable, overrideAudit } from './access.js';
import { assertEditable } from './move-occurrence.js';
import { toOccurrenceView, type OccurrenceView } from './occurrence-view.js';
import type { Actor, GroupDeps } from './ports.js';

export async function cancelOccurrence(
  deps: GroupDeps,
  actor: Actor,
  id: string,
  requestId: string,
): Promise<OccurrenceView> {
  const { o, group } = await manageable(deps, actor, id);
  const now = deps.clock();
  assertEditable(o, now);
  const audit = overrideAudit(actor, group, requestId, now, {
    action: 'occurrence.cancelled',
    targetType: 'occurrence',
    targetId: id,
  });
  return toOccurrenceView(await deps.occurrences.cancel(id, o.version, audit), now);
}
