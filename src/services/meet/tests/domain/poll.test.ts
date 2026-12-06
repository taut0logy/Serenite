import { expect, test } from 'vitest';
import { closePoll, createPoll, pollView, vote, type Poll } from '../../src/domain/poll.js';

const input = { question: ' Ready? ', options: ['Yes', ' No '] };
const open = (): Poll => createPoll(null, input, 'p1') as Poll;

test('create trims and validates', () => {
  expect(open()).toMatchObject({
    id: 'p1',
    question: 'Ready?',
    options: ['Yes', 'No'],
    closed: false,
  });
  expect(createPoll(null, { question: '', options: ['a', 'b'] }, 'x')).toEqual({
    error: 'meet.validation',
  });
  expect(createPoll(null, { question: 'q', options: ['a'] }, 'x')).toEqual({
    error: 'meet.validation',
  });
  expect(createPoll(null, { question: 'q', options: ['a', 'b', 'c', 'd', 'e', 'f'] }, 'x')).toEqual(
    {
      error: 'meet.validation',
    },
  );
  expect(createPoll(null, { question: 'q', options: ['a', ' '] }, 'x')).toEqual({
    error: 'meet.validation',
  });
});

test('poll: second open poll refused; vote changes until closed; counts hidden until closed; mine shown', () => {
  const p = open();
  expect(createPoll(p, input, 'p2')).toEqual({ error: 'meet.poll_open' });
  let v = vote(p, 'u1', 0);
  v = vote(v, 'u2', 1);
  v = vote(v, 'u1', 1);
  expect(pollView(v, 'u1')).toEqual({
    id: 'p1',
    question: 'Ready?',
    options: ['Yes', 'No'],
    closed: false,
    mine: 1,
    counts: null,
  });
  expect(pollView(v, 'u3').mine).toBeNull();
  const c = closePoll(v);
  expect(pollView(c, 'u1')).toMatchObject({ closed: true, mine: 1, counts: [0, 2] });
  expect(vote(c, 'u1', 0)).toBe(c);
  expect(createPoll(c, input, 'p2')).toMatchObject({ id: 'p2' });
});

test('out of range votes are ignored', () => {
  const p = open();
  expect(vote(p, 'u1', 2).votes.size).toBe(0);
  expect(vote(p, 'u1', -1).votes.size).toBe(0);
  expect(vote(p, 'u1', 0.5).votes.size).toBe(0);
});
