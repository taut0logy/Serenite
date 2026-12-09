import { decryptJson, encryptJson, makeContext, type Bytes } from '@serenite/crypto';

export const KINDS = ['person', 'hard', 'helps', 'goal', 'plan'] as const;
export const SOURCES = ['seed', 'chat', 'diary', 'user'] as const;
export type NoteKind = (typeof KINDS)[number];

export interface Note {
  id: string;
  kind: NoteKind;
  text: string;
  date?: string | null;
  source: (typeof SOURCES)[number];
  lastReferenced: string;
  archived: boolean;
}

export interface Notebook {
  notes: Note[];
}

export interface Line {
  role: 'user' | 'assistant';
  text: string;
}

const notebookContext = (userId: string) => makeContext('companion-notebook', userId, 'notebook');
const turnContext = (userId: string, conversationId: string, seq: number) =>
  makeContext('companion-turn', userId, `${conversationId}-${seq}`);

const text = (v: unknown): v is string => typeof v === 'string';

function checkNote(n: Note): Note | null {
  if (!text(n?.id) || !text(n.text) || !KINDS.includes(n.kind) || !text(n.lastReferenced))
    return null;
  return {
    id: n.id,
    kind: n.kind,
    text: n.text,
    date: text(n.date) ? n.date : null,
    source: SOURCES.includes(n.source) ? n.source : 'chat',
    lastReferenced: n.lastReferenced,
    archived: n.archived === true,
  };
}

export function checkNotebook(book: Partial<Notebook> | undefined): Notebook {
  if (!Array.isArray(book?.notes)) throw new Error('unreadable notebook');
  return { notes: book.notes.map(checkNote).filter((n): n is Note => n !== null) };
}

export const sealNotebook = (key: Bytes, userId: string, book: Notebook) =>
  encryptJson(key, book, notebookContext(userId));

export const openNotebook = async (key: Bytes, userId: string, blob: string) =>
  checkNotebook(await decryptJson<Notebook>(key, blob, notebookContext(userId)));

export const sealTurn = (
  key: Bytes,
  userId: string,
  conversationId: string,
  seq: number,
  l: Line,
) => encryptJson(key, l, turnContext(userId, conversationId, seq));

export async function openTurn(
  key: Bytes,
  userId: string,
  conversationId: string,
  seq: number,
  blob: string,
): Promise<Line> {
  const line = await decryptJson<Line>(key, blob, turnContext(userId, conversationId, seq));
  if ((line?.role !== 'user' && line?.role !== 'assistant') || !text(line.text))
    throw new Error('unreadable turn');
  return { role: line.role, text: line.text };
}
