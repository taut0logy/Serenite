import { NotifyAdminAction } from '@serenite/contracts';
import { CRISIS_VERIFIED_ON } from '@serenite/crisis';
import {
  canCancel,
  completeEntries,
  decideSign,
  validEntries,
  verifiedOnOk,
  packageEntries,
  type CrisisEntry,
  type EntryInput,
} from '../domain/crisis-version.js';
import type { AdminCtx, CrisisStore, CrisisVersion } from './crisis-ports.js';
import { NotifyError, pending, type PendingEvent } from './ports.js';

const audit = (
  ctx: AdminCtx & { actorRole?: string },
  at: Date,
  action: string,
  targetId: string,
  reason?: string,
): PendingEvent =>
  pending(NotifyAdminAction, {
    actorId: ctx.actorId,
    actorRole: ctx.actorRole ?? 'admin',
    action,
    targetType: 'crisis_version',
    targetId,
    ...(reason !== undefined && { reason }),
    requestId: ctx.requestId,
    at: at.toISOString(),
  });

const SYSTEM: AdminCtx & { actorRole: string } = {
  actorId: 'system',
  actorRole: 'system',
  requestId: 'crisis-activation-loop',
};

export const listCrisis = async (
  store: CrisisStore,
): Promise<{ active: CrisisVersion | null; drafts: CrisisVersion[] }> => ({
  active: await store.active(),
  drafts: await store.open(),
});

export const draftCrisis = async (
  store: CrisisStore,
  ctx: AdminCtx,
  input: EntryInput[],
  now: Date,
): Promise<CrisisVersion> => {
  const entries = completeEntries(input);
  if (!entries) throw new NotifyError('notify.validation');
  return store.tx(async (tx) => {
    const row = await tx.insertDraft(entries, ctx.actorId);
    await tx.emit([audit(ctx, now, 'crisis.drafted', row.id)]);
    return row;
  });
};

export const signCrisis = async (
  store: CrisisStore,
  ctx: AdminCtx,
  id: string,
  body: { reason: string; verifiedOn: string },
  now: Date,
): Promise<CrisisVersion> => {
  if (!verifiedOnOk(body.verifiedOn, now)) throw new NotifyError('notify.validation');
  return store.tx(async (tx) => {
    const row = await tx.lock(id);
    if (!row) throw new NotifyError('notify.not_found');
    const decision = decideSign(row, ctx.actorId, await tx.adminsExcluding(ctx.actorId), now);
    if (decision.kind === 'refuse') throw new NotifyError(decision.code);
    const liveAt = decision.kind === 'pending' ? decision.liveAt : now;
    await tx.markSigned(id, {
      signedBy: ctx.actorId,
      signedAt: now,
      liveAt,
      verifiedOn: body.verifiedOn,
    });
    const events = [audit(ctx, now, 'crisis.signed', id, body.reason)];
    if (decision.kind === 'activate') {
      await tx.activate(id);
      events.push(audit(ctx, now, 'crisis.activated', id));
    }
    await tx.emit(events);
    return (await tx.lock(id))!;
  });
};

export const cancelCrisis = (
  store: CrisisStore,
  ctx: AdminCtx,
  id: string,
  reason: string,
  now: Date,
): Promise<void> =>
  store.tx(async (tx) => {
    const row = await tx.lock(id);
    if (!row) throw new NotifyError('notify.not_found');
    if (!canCancel(row.status)) throw new NotifyError('crisis.invalid_state');
    await tx.cancel(id);
    await tx.emit([audit(ctx, now, 'crisis.cancelled', id, reason)]);
  });

export async function activateDue(store: CrisisStore, now: Date): Promise<number> {
  let n = 0;
  for (const id of await store.dueIds(now)) {
    const done = await store.tx(async (tx) => {
      const row = await tx.lock(id);
      if (row?.status !== 'pending' || !row.liveAt || row.liveAt > now) return false;
      if (!row.signedBy || !(await tx.isAdmin(row.signedBy))) {
        await tx.cancel(id);
        await tx.emit([audit(SYSTEM, now, 'crisis.cancelled', id, 'signer no longer admin')]);
        return false;
      }
      await tx.activate(id);
      await tx.emit([audit(SYSTEM, now, 'crisis.activated', id)]);
      return true;
    });
    if (done) n += 1;
  }
  return n;
}

export async function publicCrisis(
  store: CrisisStore,
  warn?: (msg: string) => void,
): Promise<{ entries: CrisisEntry[]; verifiedOn: string | null; failed: boolean }> {
  const fallback = (failed: boolean) => ({
    entries: packageEntries(),
    verifiedOn: CRISIS_VERIFIED_ON,
    failed,
  });
  try {
    const active = await store.active();
    if (!active) return fallback(false);
    const entries = validEntries(active.entries);
    if (entries) return { entries, verifiedOn: active.verifiedOn, failed: false };
    warn?.('active crisis version is malformed');
  } catch {
    warn?.('crisis version could not be read');
  }
  return fallback(true);
}
