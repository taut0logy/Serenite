import { manageable } from './access.js';
import { assertEditable } from './move-occurrence.js';
import { toOccurrenceView, type OccurrenceView } from './occurrence-view.js';
import type { Actor, GroupDeps } from './ports.js';

export async function cancelOccurrence(
  deps: GroupDeps,
  actor: Actor,
  id: string,
): Promise<OccurrenceView> {
  const o = await manageable(deps, actor, id);
  assertEditable(o, deps.clock());
  return toOccurrenceView(await deps.occurrences.cancel(id, o.version), deps.clock());
}
