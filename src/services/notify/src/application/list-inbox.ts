import type { InboxItem, InboxReader } from './ports.js';

export async function listInbox(
  inbox: InboxReader,
  userId: string,
  limit: number,
  cursor?: string,
): Promise<{ items: InboxItem[]; next: string | null }> {
  const rows = await inbox.list(userId, limit + 1, cursor);
  const items = rows.slice(0, limit);
  return { items, next: rows.length > limit ? items[items.length - 1]!.id : null };
}

export const SUMMARY_CAP = 100;

export const unreadSummary = (inbox: InboxReader, userId: string): Promise<number> =>
  inbox.unread(userId, SUMMARY_CAP);
