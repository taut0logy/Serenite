import { MEET_LIMITS } from '@serenite/contracts';

export type ChatMessage = { id: string; peerId: string; name: string; text: string; at: number };

export const appendChat = (
  log: ChatMessage[],
  m: ChatMessage,
  max: number = MEET_LIMITS.chatHistory,
): ChatMessage[] => [...log, m].slice(-max);
