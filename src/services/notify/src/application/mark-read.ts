import type { InboxReader } from './ports.js';

export const markRead = (
  inbox: InboxReader,
  userId: string,
  ids: string[] | 'all',
): Promise<void> => inbox.markRead(userId, ids);
