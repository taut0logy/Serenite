import { nextStep } from '@serenite/assessment-banks';
import { decryptJson, encryptJson, type Bytes } from '@serenite/crypto';
import { draftContext, type Draft } from './context';

export const sealDraft = (key: Bytes, userId: string, draft: Draft) =>
  encryptJson(key, draft, draftContext(userId));

// A draft of an older shape must read as unreadable, not crash later in nextStep.
export function checkDraft(draft: Draft): Draft {
  const s = draft?.session;
  if (
    typeof draft?.sittingId !== 'string' ||
    typeof s?.seed !== 'number' ||
    typeof s.riskDetected !== 'boolean' ||
    !Array.isArray(s.history) ||
    typeof s.responses !== 'object' ||
    s.responses === null
  )
    throw new Error('unreadable draft');
  nextStep(s);
  return draft;
}

export const openDraft = async (key: Bytes, userId: string, blob: string) =>
  checkDraft(await decryptJson<Draft>(key, blob, draftContext(userId)));
