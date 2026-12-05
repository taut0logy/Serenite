import { decryptJson, encryptJson, type Bytes } from '@serenite/crypto';
import { draftContext, type Draft } from './context';

export const sealDraft = (key: Bytes, userId: string, draft: Draft) =>
  encryptJson(key, draft, draftContext(userId));

export const openDraft = (key: Bytes, userId: string, blob: string) =>
  decryptJson<Draft>(key, blob, draftContext(userId));
