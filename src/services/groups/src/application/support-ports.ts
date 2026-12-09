import type { Clock, PendingEvent } from './pending-event.js';
import type { SuggestionStore } from './suggestion-ports.js';
import type { UserDirectory } from './user-ports.js';

export interface SupportThread {
  id: string;
  memberId: string;
  status: 'open' | 'claimed' | 'closed';
  claimedBy: string | null;
  assessmentId: string | null;
  reason: 'assessment' | 'companion';
  level: number | null;
  openedAt: Date;
  lastEscalatedAt: Date;
  claimedAt: Date | null;
  closedAt: Date | null;
}

export interface SupportMessageRow {
  id: string;
  senderId: string | null;
  text: string;
  createdAt: Date;
}

export interface QueuedThread extends SupportThread {
  messageCount: number;
  lastMessageAt: Date | null;
}

export interface QueueCursor {
  status: 'open' | 'claimed';
  openedAt: Date;
  id: string;
}

type ThreadEvents = (thread: SupportThread) => PendingEvent[];

// Writes lock the acting user, then the thread row, and enqueue events built from the locked row.
export interface SupportStore {
  // A purged user gets nothing; an escalation on a live thread is remembered without events.
  open(
    req: {
      id: string;
      memberId: string;
      assessmentId: string | null;
      reason: 'assessment' | 'companion';
      level: number | null;
      at: Date;
    },
    events: ThreadEvents,
  ): Promise<void>;
  get(id: string): Promise<SupportThread | null>;
  byMember(memberId: string): Promise<SupportThread | null>;
  queue(limit: number, after?: QueueCursor): Promise<QueuedThread[]>;
  messages(threadId: string, after?: string): Promise<SupportMessageRow[]>;
  lastResponderMessageAt(thread: SupportThread): Promise<Date | null>;
  claim(id: string, responderId: string, now: Date, events: ThreadEvents): Promise<SupportThread>;
  // Reopens at once when an escalation came in after the claim, emitting `events`.
  close(
    id: string,
    holderId: string,
    now: Date,
    events: ThreadEvents,
    closedEvents: ThreadEvents,
  ): Promise<SupportThread>;
  release(
    id: string,
    actorId: string,
    admin: boolean,
    now: Date,
    events: ThreadEvents,
  ): Promise<SupportThread>;
  // Closed threads cannot be assigned; the responder must hold a staff role.
  // `released` is true when another responder held the thread, so it is handed over in one step.
  assign(
    id: string,
    responderId: string,
    now: Date,
    events: (thread: SupportThread, released: boolean) => PendingEvent[],
  ): Promise<SupportThread>;
  health(limit: number): Promise<{ threads: SupportThread[]; unassigned: number }>;
  releaseHeldBy(userId: string, now: Date, events: ThreadEvents): Promise<void>;
  // The stamp rises per thread so a (createdAt, id) cursor never skips a message.
  post(
    req: {
      id: string;
      threadId: string;
      senderId: string;
      text: string;
      clock: Clock;
      decide: (thread: SupportThread) => void;
    },
    events: (thread: SupportThread, message: SupportMessageRow) => PendingEvent[],
  ): Promise<SupportMessageRow>;
}

export interface SupportDeps {
  support: SupportStore;
  suggestions: SuggestionStore;
  directory: UserDirectory;
  clock: Clock;
  newId: () => string;
}
