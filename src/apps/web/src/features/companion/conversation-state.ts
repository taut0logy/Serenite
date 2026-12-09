import type { Expression, SafetyFrame, ServerFrame } from './live-client';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export type Phase =
  'idle' | 'connecting' | 'ready' | 'replying' | 'ended' | 'expired' | 'replaced' | 'lost';

export interface Safety {
  level: number;
  resources: boolean;
  responderOffered: boolean;
  countdownEndsAt: string | null;
  contactsAlerted: boolean;
  stopped: boolean;
}

export interface ConversationState {
  phase: Phase;
  messages: Message[];
  expression: Expression;
  safety: Safety;
  error: string | null;
}

export const initialSafety: Safety = {
  level: 0,
  resources: false,
  responderOffered: false,
  countdownEndsAt: null,
  contactsAlerted: false,
  stopped: false,
};

export const initialState: ConversationState = {
  phase: 'idle',
  messages: [],
  expression: 'neutral',
  safety: initialSafety,
  error: null,
};

export type Action =
  | { type: 'frame'; frame: ServerFrame }
  | { type: 'send'; id: string; text: string }
  | { type: 'phase'; phase: Phase }
  | { type: 'not_now' }
  | { type: 'reset' };

// The ladder never steps down inside a conversation, so the level only rises.
function applySafety(prev: Safety, f: SafetyFrame): Safety {
  const level = Math.max(prev.level, f.level);
  const alerted = prev.contactsAlerted || f.contactsAlerted === true;
  return {
    level,
    resources: prev.resources || f.resources || level >= 1,
    responderOffered: prev.responderOffered || f.responderOffered,
    countdownEndsAt: alerted ? null : (f.countdownEndsAt ?? prev.countdownEndsAt),
    contactsAlerted: alerted,
    stopped: prev.stopped && !f.countdownEndsAt,
  };
}

function append(messages: Message[], text: string): Message[] {
  const last = messages[messages.length - 1];
  return last?.role === 'assistant'
    ? [...messages.slice(0, -1), { ...last, text: last.text + text }]
    : messages;
}

export function reduce(state: ConversationState, action: Action): ConversationState {
  if (action.type === 'reset') return initialState;
  if (action.type === 'phase') return { ...state, phase: action.phase };
  if (action.type === 'not_now')
    return { ...state, safety: { ...state.safety, countdownEndsAt: null, stopped: true } };
  if (action.type === 'send')
    return {
      ...state,
      error: null,
      messages: [...state.messages, { id: action.id, role: 'user', text: action.text }],
    };
  const f = action.frame;
  switch (f.type) {
    case 'ready':
      return { ...state, phase: state.phase === 'connecting' ? 'ready' : state.phase };
    case 'reply_start':
      return {
        ...state,
        phase: 'replying',
        expression: f.expression,
        messages: [...state.messages, { id: f.turnId, role: 'assistant', text: '' }],
      };
    case 'reply_delta':
      return { ...state, messages: append(state.messages, f.text) };
    case 'expression':
      return { ...state, expression: f.id };
    case 'reply_end':
      return { ...state, phase: 'ready', expression: 'listening' };
    case 'transcript':
      return state;
    case 'safety':
      return { ...state, safety: applySafety(state.safety, f) };
    case 'error':
      return {
        ...state,
        phase:
          state.phase === 'replying'
            ? 'ready'
            : state.phase === 'connecting'
              ? 'lost'
              : state.phase,
        error: f.code,
      };
  }
}
