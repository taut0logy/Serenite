import { expect, test } from 'vitest';
import {
  ContactAlerted,
  DeliverMessage,
  RiskFlagged,
  SERVICE_POLICY,
  STREAMS,
  SupportClosed,
  UserDeleted,
} from '../src/index.js';

test('assistant publishes its own subjects and consumes deletions and support closes', () => {
  expect(SERVICE_POLICY.assistant.publish).toEqual(['assistant.>']);
  expect(SERVICE_POLICY.assistant.consume).toEqual([
    { stream: 'AUTH', filter: UserDeleted.type, durable: 'assistant-user-deleted' },
    { stream: 'GROUPS', filter: SupportClosed.type, durable: 'assistant-support-closed' },
  ]);
  expect(STREAMS.map((s) => s.name)).toContain('ASSISTANT');
});

test('groups and analytics consume the risk flag', () => {
  const flagged = (stream: string, durable: string) => ({
    stream,
    filter: RiskFlagged.type,
    durable,
  });
  expect(SERVICE_POLICY.groups.consume).toContainEqual(
    flagged('ASSISTANT', 'groups-companion-risk'),
  );
  expect(SERVICE_POLICY.analytics.consume).toContainEqual(
    flagged('ASSISTANT', 'analytics-companion-risk'),
  );
});

test('risk flag is ids and a level 1 to 3 only', () => {
  const ok = { userId: 'u', level: 3, at: '2026-12-09T10:00:00Z' };
  expect(RiskFlagged.data.safeParse(ok).success).toBe(true);
  expect(RiskFlagged.data.safeParse({ ...ok, level: 4 }).success).toBe(false);
  expect(RiskFlagged.data.safeParse({ ...ok, text: 'x' }).success).toBe(false);
});

test('contact alert carries ids and a channel only', () => {
  const ok = { userId: 'u', contactId: 'c', channel: 'sms', at: '2026-12-09T10:00:00Z' };
  expect(ContactAlerted.data.safeParse(ok).success).toBe(true);
  expect(ContactAlerted.data.safeParse({ ...ok, channel: 'push' }).success).toBe(false);
});

test('deliver message allows fixed templates and no free text', () => {
  const ok = {
    channel: 'email',
    to: 'a@b.co',
    template: 'contact_alert',
    locale: 'bn',
    params: { senderName: 'Sam' },
  };
  expect(DeliverMessage.safeParse(ok).success).toBe(true);
  expect(DeliverMessage.safeParse({ ...ok, template: 'other' }).success).toBe(false);
  expect(
    DeliverMessage.safeParse({ ...ok, params: { senderName: 'Sam', text: 'hi' } }).success,
  ).toBe(false);
});
