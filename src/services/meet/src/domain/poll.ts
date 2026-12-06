import { MEET_LIMITS, type PollView } from '@serenite/contracts';

export type Poll = {
  id: string;
  question: string;
  options: string[];
  votes: Map<string, number>;
  closed: boolean;
};
export type PollInput = { question: string; options: string[] };

const [minOptions, maxOptions] = MEET_LIMITS.pollOptions;

export function createPoll(
  current: Poll | null,
  input: PollInput,
  id: string,
): Poll | { error: 'meet.poll_open' | 'meet.validation' } {
  if (current && !current.closed) return { error: 'meet.poll_open' };
  const question = input.question.trim();
  const options = input.options.map((o) => o.trim());
  const valid =
    question.length > 0 &&
    question.length <= MEET_LIMITS.pollQuestionMax &&
    options.length >= minOptions &&
    options.length <= maxOptions &&
    options.every((o) => o.length > 0 && o.length <= MEET_LIMITS.pollOptionMax);
  return valid
    ? { id, question, options, votes: new Map(), closed: false }
    : { error: 'meet.validation' };
}

export function vote(p: Poll, userId: string, option: number): Poll {
  if (p.closed || !Number.isInteger(option) || option < 0 || option >= p.options.length) return p;
  return { ...p, votes: new Map(p.votes).set(userId, option) };
}

export const closePoll = (p: Poll): Poll => ({ ...p, closed: true });

export function pollView(p: Poll, forUserId: string): PollView {
  const counts = p.options.map(() => 0);
  for (const o of p.votes.values()) counts[o] = (counts[o] ?? 0) + 1;
  return {
    id: p.id,
    question: p.question,
    options: p.options,
    closed: p.closed,
    mine: p.votes.get(forUserId) ?? null,
    counts: p.closed ? counts : null,
  };
}
