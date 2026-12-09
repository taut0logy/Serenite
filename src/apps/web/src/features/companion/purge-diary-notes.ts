import type { Bytes } from '@serenite/crypto';
import { ApiProblem } from '../vault/api-problem';
import type { CompanionApi } from './companion-api';
import { openNotebook, sealNotebook } from './companion-codec';

type Api = Pick<CompanionApi, 'notebook' | 'putNotebook'>;

async function once(key: Bytes, userId: string, api: Api) {
  const row = await api.notebook();
  if (!row) return;
  const book = await openNotebook(key, userId, row.blob);
  const notes = book.notes.filter((n) => n.source !== 'diary');
  if (notes.length === book.notes.length) return;
  await api.putNotebook(await sealNotebook(key, userId, { notes }), { revision: row.revision });
}

export async function purgeDiaryNotes(key: Bytes, userId: string, api: Api) {
  try {
    await once(key, userId, api);
  } catch (cause) {
    if (!(cause instanceof ApiProblem && cause.status === 412)) throw cause;
    await once(key, userId, api);
  }
}
