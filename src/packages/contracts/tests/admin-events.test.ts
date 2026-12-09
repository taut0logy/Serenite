import { expect, test } from 'vitest';
import {
  adminActionEvent,
  GroupsAdminAction,
  SERVICE_POLICY,
  UserSuspended,
} from '../src/index.js';

const data = {
  actorId: 'a',
  actorRole: 'admin',
  action: 'group.archive',
  targetType: 'group',
  targetId: 'g',
  requestId: 'r',
  at: '2026-12-09T10:00:00.000Z',
};

test('admin action events are strict, ids and reason only, one type per service', () => {
  expect(GroupsAdminAction.type).toBe('groups.admin.action.v1');
  expect(adminActionEvent('notify').type).toBe('notify.admin.action.v1');
  expect(GroupsAdminAction.data.safeParse({ ...data, reason: 'x'.repeat(500) }).success).toBe(true);
  expect(GroupsAdminAction.data.safeParse({ ...data, reason: 'x'.repeat(501) }).success).toBe(
    false,
  );
  expect(GroupsAdminAction.data.safeParse({ ...data, email: 'a@b.co' }).success).toBe(false);
});

test('auth consumes every admin action, notify hears suspensions', () => {
  const filters = SERVICE_POLICY.auth.consume.map((c) => c.filter);
  expect(filters.sort()).toEqual(
    ['analytics', 'assistant', 'groups', 'notify', 'profile'].map((s) => `${s}.admin.action.v1`),
  );
  expect(SERVICE_POLICY.notify.consume.map((c) => c.filter)).toContain(UserSuspended.type);
});
