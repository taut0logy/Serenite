'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { Link } from '@/i18n/navigation';
import { ArchiveDialog } from './archive-dialog';
import { attempt, loadGroup, type Group, type Occurrence } from './admin-api';
import { FacilitatorPicker } from './facilitator-picker';
import { GroupForm } from './group-form';
import { NotAvailable } from './not-available';
import { OccurrenceList } from './occurrence-list';
import { RosterSection } from './roster-section';
import { ScheduleForm } from './schedule-form';
import { problemCode, useGroupProblem } from './use-group-problem';
import { useStaffRoles } from './use-staff-roles';
import { VersionConflictDialog } from './version-conflict-dialog';

type State =
  { status: 'loading' } | { status: 'failed'; error: unknown } | { status: 'ready'; group: Group };

export function GroupEditor({ groupId }: { groupId: string }) {
  const t = useTranslations('groupAdmin.editor');
  const problem = useGroupProblem();
  const { isAdmin } = useStaffRoles();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [from, setFrom] = useState<Occurrence | null>(null);
  const [listKey, setListKey] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const schedule = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const result = await attempt(() => loadGroup(groupId));
    setState(
      'data' in result
        ? { status: 'ready', group: result.data }
        : { status: 'failed', error: result.error },
    );
    return 'data' in result;
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (from) schedule.current?.scrollIntoView({ block: 'start' });
  }, [from]);

  const reloadAfterConflict = async () => {
    setReloading(true);
    if (await load()) setConflict(false);
    setReloading(false);
  };

  const refreshSessions = () => {
    setFrom(null);
    setListKey((k) => k + 1);
    void load();
  };

  if (state.status === 'loading') return <LoadingStatus />;
  if (state.status === 'failed') {
    return problemCode(state.error) === 'group.not_found' ||
      problemCode(state.error) === 'auth.forbidden' ? (
      <NotAvailable />
    ) : (
      <LoadFailed
        message={`${t('loadFailed')} ${problem(state.error)}`}
        onRetry={() => void load()}
      />
    );
  }
  const { group } = state;
  if (!isAdmin && !group.isFacilitator) return <NotAvailable />;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h2 className="text-xl font-semibold break-words">{group.name}</h2>
        <p className="text-sm text-muted-foreground">
          {t('summary', { count: group.memberCount, capacity: group.capacity })}
        </p>
        <Button asChild variant="link" className="justify-self-start px-0">
          <Link href="/groups/manage">{t('back')}</Link>
        </Button>
        {isAdmin && (
          <Button asChild variant="link" className="justify-self-start px-0">
            <Link href={`/admin/groups/${group.id}/members`}>{t('members')}</Link>
          </Button>
        )}
      </div>
      {isAdmin && (
        <>
          <AccountSection title={t('details')}>
            <GroupForm
              key={group.id}
              group={group}
              onSaved={(saved) => setState({ status: 'ready', group: saved })}
              onConflict={() => setConflict(true)}
            />
          </AccountSection>
          <FacilitatorPicker group={group} onChanged={() => void load()} />
        </>
      )}
      <RosterSection groupId={group.id} />
      <div ref={schedule} tabIndex={-1} className="scroll-mt-20 outline-none">
        <ScheduleForm
          key={group.id}
          group={group}
          from={from}
          onSaved={(saved) => {
            setState({ status: 'ready', group: saved });
            setFrom(null);
            setListKey((k) => k + 1);
          }}
          onConflict={() => setConflict(true)}
          onPast={refreshSessions}
          onWhole={() => setFrom(null)}
        />
      </div>
      <OccurrenceList
        key={listKey}
        group={group}
        onFollow={setFrom}
        onChanged={() => void load()}
      />
      {isAdmin && (
        <AccountSection title={t('archiveTitle')} tone="danger">
          <ArchiveDialog group={group} />
        </AccountSection>
      )}
      <VersionConflictDialog
        open={conflict}
        pending={reloading}
        onReload={() => void reloadAfterConflict()}
      />
    </div>
  );
}
