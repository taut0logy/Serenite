import { displayName } from '../domain/display-name.js';
import { GroupError, type Actor, type SupportDeps, type SupportThread } from './ports.js';

export interface ThreadView {
  id: string;
  status: SupportThread['status'];
  openedAt: string;
  reason: SupportThread['reason'];
  level: number | null;
  claimedAt: string | null;
  closedAt: string | null;
  memberName: string;
  responderName: string | null;
  lastResponderMessageAt: string | null;
  heldByMe: boolean;
  messages: Array<{
    id: string;
    text: string;
    sentAt: string;
    from: 'member' | 'responder' | 'former';
    mine: boolean;
  }>;
}

export const isStaff = (actor: Actor): boolean =>
  actor.roles.includes('responder') || actor.roles.includes('admin');

export const iso = (d: Date | null): string | null => d?.toISOString() ?? null;

export const nameOf = async (deps: SupportDeps, userId: string | null): Promise<string | null> =>
  userId === null ? null : displayName(await deps.directory.name(userId));

export async function notOwn(deps: SupportDeps, actor: Actor, id: string): Promise<void> {
  if ((await deps.support.get(id))?.memberId === actor.userId) {
    throw new GroupError('support.own_thread');
  }
}

export async function readable(
  deps: SupportDeps,
  actor: Actor,
  id: string,
): Promise<SupportThread> {
  const thread = await deps.support.get(id);
  if (!thread || (thread.memberId !== actor.userId && !isStaff(actor))) {
    throw new GroupError('support.not_found');
  }
  return thread;
}

export async function toView(
  deps: SupportDeps,
  viewerId: string,
  thread: SupportThread,
  after?: string,
): Promise<ThreadView> {
  const [messages, memberName, responderName, lastResponderMessageAt] = await Promise.all([
    deps.support.messages(thread.id, after),
    nameOf(deps, thread.memberId),
    nameOf(deps, thread.claimedBy),
    deps.support.lastResponderMessageAt(thread),
  ]);
  return {
    id: thread.id,
    status: thread.status,
    openedAt: thread.openedAt.toISOString(),
    reason: thread.reason,
    level: thread.level,
    claimedAt: iso(thread.claimedAt),
    closedAt: iso(thread.closedAt),
    memberName: memberName!,
    responderName,
    lastResponderMessageAt: iso(lastResponderMessageAt),
    heldByMe: thread.status === 'claimed' && thread.claimedBy === viewerId,
    messages: messages.map((m) => ({
      id: m.id,
      text: m.text,
      sentAt: m.createdAt.toISOString(),
      from:
        m.senderId === null ? 'former' : m.senderId === thread.memberId ? 'member' : 'responder',
      mine: m.senderId === viewerId,
    })),
  };
}
