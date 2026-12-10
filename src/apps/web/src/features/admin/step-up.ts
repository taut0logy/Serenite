export const STEP_UP_EVENT = 'admin:step-up';
export const STEP_UP_CLEAR_EVENT = 'admin:step-up-clear';

export type StepUpKind = 'reauth' | 'two_factor';

const KINDS: Record<string, StepUpKind> = {
  'auth.reauth_required': 'reauth',
  'auth.two_factor_required': 'two_factor',
};

export class StepUpRequired extends Error {
  constructor(readonly kind: StepUpKind) {
    super(kind);
  }
}

export async function withStepUp<T>(call: () => Promise<T>): Promise<T> {
  try {
    const result = await call();
    window.dispatchEvent(new Event(STEP_UP_CLEAR_EVENT));
    return result;
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    const kind = typeof code === 'string' ? KINDS[code] : undefined;
    if (!kind) throw error;
    window.dispatchEvent(new CustomEvent(STEP_UP_EVENT, { detail: kind }));
    throw new StepUpRequired(kind);
  }
}
