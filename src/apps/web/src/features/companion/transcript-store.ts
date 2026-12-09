import type { Bytes } from '@serenite/crypto';
import type { CompanionApi } from './companion-api';
import { openTurn, sealTurn, type Line } from './companion-codec';

export async function saveLine(
  api: Pick<CompanionApi, 'putTurn'>,
  key: Bytes,
  userId: string,
  conversationId: string,
  seq: number,
  line: Line,
) {
  await api.putTurn(conversationId, seq, await sealTurn(key, userId, conversationId, seq, line));
}

export async function loadTranscript(
  api: Pick<CompanionApi, 'turns'>,
  key: Bytes,
  userId: string,
  conversationId: string,
): Promise<Line[]> {
  const rows = [...(await api.turns(conversationId))].sort((a, b) => a.seq - b.seq);
  const lines = await Promise.all(
    rows.map((r) => openTurn(key, userId, conversationId, r.seq, r.blob).catch(() => null)),
  );
  return lines.filter((l): l is Line => l !== null);
}
