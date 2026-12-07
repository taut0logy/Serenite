import type { FormState } from './preferences-form-state';

const KEY = 'serenite.notify.draft';

export const writeDraft = (state: FormState) => sessionStorage.setItem(KEY, JSON.stringify(state));

export const clearDraft = () => sessionStorage.removeItem(KEY);

export function readDraft(): Partial<FormState> | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<FormState> | null;
  } catch {
    return null;
  }
}
