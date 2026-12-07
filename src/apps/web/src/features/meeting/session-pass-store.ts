const PREFIX = 'meet.pass.';

const store = () => (typeof window === 'undefined' ? null : window.sessionStorage);

export const savePass = (occurrenceId: string, pass: string) =>
  store()?.setItem(PREFIX + occurrenceId, pass);

export const loadPass = (occurrenceId: string): string | null =>
  store()?.getItem(PREFIX + occurrenceId) ?? null;

export const clearPass = (occurrenceId: string) => store()?.removeItem(PREFIX + occurrenceId);

export function clearAllPasses() {
  const s = store();
  if (!s) return;
  for (const key of Object.keys(s)) if (key.startsWith(PREFIX)) s.removeItem(key);
}
