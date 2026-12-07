import { MeetError } from './signaling-client';

const KEYS: Record<string, 'rateLimited' | 'chatOff' | 'pollOpen' | 'forbidden'> = {
  'meet.rate_limited': 'rateLimited',
  'meet.chat_off': 'chatOff',
  'meet.poll_open': 'pollOpen',
  'meet.forbidden': 'forbidden',
};

export const liveProblemKey = (error: unknown) =>
  `problems.${(error instanceof MeetError && KEYS[error.code]) || 'generic'}` as const;
