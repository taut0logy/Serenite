import { toViews, type GroupView } from './group-view.js';
import type { GroupDeps, PageCursor } from './ports.js';

export async function listGroups(
  deps: GroupDeps,
  q: {
    limit: number;
    cursor?: PageCursor | undefined;
    ids?: string[] | undefined;
    viewerId?: string;
  },
): Promise<{ items: GroupView[]; next: PageCursor | null }> {
  const rows = await deps.groups.page(q.limit + 1, q.cursor, q.ids);
  const page = rows.slice(0, q.limit);
  const last = page.at(-1);
  return {
    items: await toViews(deps, page, q.viewerId),
    next: rows.length > q.limit && last ? { name: last.name, id: last.id } : null,
  };
}
