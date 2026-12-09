import type { StartContext } from './live-client';

export const START_MAX_BYTES = 60 * 1024;
export const CLOSE_TOO_BIG = 1009;

const size = (context: StartContext) => new TextEncoder().encode(JSON.stringify(context)).length;

export function clampStart(context: StartContext, max = START_MAX_BYTES): StartContext {
  const diary = context.diary && {
    ...context.diary,
    weekly: [...context.diary.weekly],
    monthly: [...context.diary.monthly],
  };
  const out: StartContext = { ...context, ...(diary && { diary }), history: [...context.history] };
  for (const list of [diary?.monthly, diary?.weekly, out.history] as (unknown[] | undefined)[]) {
    while (list?.length && size(out) > max) list.shift();
  }
  return out;
}
