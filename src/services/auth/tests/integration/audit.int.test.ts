import { randomUUID } from 'node:crypto';
import { AckPolicy, DeliverPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { buildEnvelope, GroupsAdminAction, SERVICE_POLICY } from '@serenite/contracts';
import { createLogger } from '@serenite/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { purgeAudit } from '../../src/application/purge-audit.js';
import { startAuditConsumers } from '../../src/infrastructure/audit-consumer.js';
import { createAuditStore, recordAudit } from '../../src/infrastructure/prisma-audit-store.js';
import { startAuth, waitFor, type Harness } from './harness.js';

let h: Harness;
let adminToken: string;
const DAY = 24 * 60 * 60 * 1000;
const entry = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  at: new Date().toISOString(),
  actorId: 'actor-1',
  actorRole: 'admin',
  action: 'user.suspend',
  targetType: 'user',
  targetId: 'target-1',
  service: 'auth',
  requestId: 'req-1',
  ...over,
});
const get = (path: string, token?: string) =>
  fetch(`${h.base}/v1/auth/admin/${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

beforeAll(async () => {
  h = await startAuth('auth_test_audit');
  const admin = await h.socialSession('audit-admin@example.com');
  await h.db.user.update({ where: { id: admin.userId }, data: { role: 'admin' } });
  await h.db.session.updateMany({ where: { userId: admin.userId }, data: { mfa: true } });
  adminToken = await h.accessToken(admin.cookie);
}, 60_000);
afterAll(() => h?.stop());

test('only admins with 2FA read the log or export', async () => {
  for (const [email, role] of [
    ['m@example.com', 'user'],
    ['f@example.com', 'facilitator'],
    ['r@example.com', 'responder'],
  ] as const) {
    const s = await h.socialSession(email);
    await h.db.user.update({ where: { id: s.userId }, data: { role } });
    const token = await h.accessToken(s.cookie);
    for (const path of ['audit', 'audit.csv']) {
      expect(await (await get(path, token)).json()).toMatchObject({ code: 'auth.forbidden' });
    }
  }
  const noOtp = await h.socialSession('audit-nootp@example.com');
  await h.db.user.update({ where: { id: noOtp.userId }, data: { role: 'admin' } });
  const res = await get('audit', await h.accessToken(noOtp.cookie));
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: 'auth.two_factor_required' });
  expect((await get('audit')).status).toBe(401);
});

test('the table is append-only for the service role', async () => {
  const e = entry();
  await recordAudit(h.db, e);
  await expect(h.db.$executeRawUnsafe(`update audit_entry set reason = 'x'`)).rejects.toThrow(
    /append-only/,
  );
  await expect(h.db.$executeRawUnsafe(`delete from audit_entry`)).rejects.toThrow(/append-only/);
  await expect(h.db.$executeRawUnsafe(`truncate audit_entry`)).rejects.toThrow(/append-only/);
});

test('purge removes rows past 730 days and keeps newer ones', async () => {
  const old = entry({ at: new Date(Date.now() - 731 * DAY).toISOString() });
  const kept = entry({ at: new Date(Date.now() - 729 * DAY).toISOString() });
  await recordAudit(h.db, old);
  await recordAudit(h.db, kept);
  await purgeAudit({ store: createAuditStore(h.db), clock: () => new Date() });
  const ids = (await h.db.auditEntry.findMany()).map((r) => r.id);
  expect(ids).toContain(kept.id);
  expect(ids).not.toContain(old.id);
});

test('routes filter, page 50/50/20 newest first, and export audits itself', async () => {
  const rows = Array.from({ length: 120 }, (_, i) =>
    entry({ targetId: 'walk', at: new Date(Date.now() - 1000 * (i + 1)).toISOString() }),
  );
  for (const r of rows) await recordAudit(h.db, r);
  const sizes: number[] = [];
  let next: string | undefined;
  let first: string | undefined;
  do {
    const q = new URLSearchParams({ target: 'walk', ...(next && { cursor: next }) });
    const page = (await (await get(`audit?${q}`, adminToken)).json()) as {
      items: Array<{ id: string }>;
      next?: string;
    };
    first ??= page.items[0]?.id;
    sizes.push(page.items.length);
    next = page.next;
  } while (next);
  expect(sizes).toEqual([50, 50, 20]);
  expect(first).toBe(rows[0]!.id);

  const csv = await get('audit.csv?target=walk', adminToken);
  expect(csv.headers.get('content-type')).toContain('text/csv');
  expect((await csv.text()).trim().split('\r\n')).toHaveLength(121);
  const exported = await h.db.auditEntry.findMany({ where: { action: 'audit.exported' } });
  expect(exported).toMatchObject([{ actorRole: 'admin', service: 'auth', targetType: 'audit' }]);

  expect((await get('audit?cursor=bad', adminToken)).status).toBe(400);
});

test('consuming the same admin action twice stores one row', async () => {
  const admin = await connect({
    servers: process.env['NATS_URL']!,
    user: 'admin',
    pass: process.env['NATS_ADMIN_PASSWORD']!,
  });
  const jsm = await jetstreamManager(admin);
  const durable = (p: string): string => `auth_test_audit_${p}`;
  const policy = SERVICE_POLICY.auth.consume.find((c) => c.filter === GroupsAdminAction.type)!;
  const all = SERVICE_POLICY.auth.consume;
  for (const c of all) {
    await jsm.consumers.delete(c.stream, durable(c.durable)).catch(() => false);
    await jsm.consumers.add(c.stream, {
      durable_name: durable(c.durable),
      ack_policy: AckPolicy.Explicit,
      deliver_policy: DeliverPolicy.New,
      filter_subject: c.filter,
    });
  }
  const log = createLogger({ service: 'auth', level: 'silent' });
  const consumers = await startAuditConsumers({ js: jetstream(admin), db: h.db, log, durable });
  const envelope = buildEnvelope(GroupsAdminAction, {
    subject: 'target-9',
    aggregateVersion: 1,
    data: {
      actorId: 'actor-9',
      actorRole: 'admin',
      action: 'group.archive',
      targetType: 'group',
      targetId: 'target-9',
      reason: 'duplicate',
      requestId: 'req-9',
      at: new Date().toISOString(),
    },
  });
  const seqs: number[] = [];
  for (let i = 0; i < 2; i++) {
    const ack = await jetstream(admin).publish(GroupsAdminAction.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    seqs.push(ack.seq);
  }
  await waitFor(async () => (await h.db.auditEntry.count({ where: { actorId: 'actor-9' } })) > 0);
  await new Promise((r) => setTimeout(r, 500));
  expect(await h.db.auditEntry.findMany({ where: { actorId: 'actor-9' } })).toMatchObject([
    { id: envelope.id, service: 'groups', action: 'group.archive', reason: 'duplicate' },
  ]);
  await consumers.stop();
  for (const s of seqs) await jsm.streams.deleteMessage(policy.stream, s).catch(() => false);
  for (const c of all) await jsm.consumers.delete(c.stream, durable(c.durable)).catch(() => false);
  await admin.close();
});

test('audit_purge refuses a cutoff inside the retention window and deletes nothing', async () => {
  const row = entry({ at: new Date(Date.now() - 731 * DAY).toISOString(), targetId: 'floor' });
  await recordAudit(h.db, row);
  await expect(
    h.db.$queryRaw`select audit_purge(${new Date(Date.now() - 729 * DAY)}::timestamptz)`,
  ).rejects.toThrow(/retention window/);
  expect(await h.db.auditEntry.count({ where: { id: row.id } })).toBe(1);
});

test('rows sharing one timestamp are each returned once across pages', async () => {
  const at = new Date(Date.now() - 5000).toISOString();
  for (let i = 0; i < 120; i++) await recordAudit(h.db, entry({ targetId: 'ties', at }));
  const seen: string[] = [];
  let next: string | undefined;
  do {
    const q = new URLSearchParams({
      target: 'ties',
      from: at.replace('Z', '+00:00'),
      ...(next && { cursor: next }),
    });
    const page = (await (await get(`audit?${q}`, adminToken)).json()) as {
      items: Array<{ id: string }>;
      next?: string;
    };
    seen.push(...page.items.map((i) => i.id));
    next = page.next;
  } while (next);
  expect(seen).toHaveLength(120);
  expect(new Set(seen).size).toBe(120);
});
