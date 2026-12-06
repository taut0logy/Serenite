import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { localDate, weekdayOf } from '../../src/domain/zoned-time.js';
import { groupBody, type Harness } from './harness.js';

export const weekly = (over: Record<string, unknown> = {}) => {
  const today = localDate(new Date(), 'Asia/Dhaka');
  return {
    cadence: 'weekly',
    weekday: weekdayOf(today),
    time: '12:00',
    durationMinutes: 60,
    timezone: 'Asia/Dhaka',
    anchorDate: today,
    ...over,
  };
};

export interface Occ {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
}

export async function makeGroup(h: Harness, over: Record<string, unknown> = {}) {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, schedule: weekly(), ...over }),
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; version: number };
}

export async function occurrences(h: Harness, groupId: string): Promise<Occ[]> {
  const res = await h.admin$('GET', `/v1/groups/${groupId}/occurrences?limit=50`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { items: Occ[] }).items;
}

export const addUser = (h: Harness, userId: string, name: string, roles = ['user']) =>
  h.db.$executeRawUnsafe(
    'insert into user_directory (user_id, name, name_version, roles, roles_version) values ($1, $2, 1, $3, 1)',
    userId,
    name,
    roles,
  );

export const code = async (res: Response) => ((await res.json()) as { code: string }).code;

export const joinGroup = (h: Harness, userId: string, groupId: string) =>
  h.db.$executeRawUnsafe(
    'insert into membership (id, group_id, user_id, joined_at) values ($1::uuid, $2::uuid, $3, now())',
    randomUUID(),
    groupId,
    userId,
  );
