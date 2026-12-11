'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { loadGroup } from '@/features/group-admin/admin-api';
import { FacilitatorPicker } from '@/features/group-admin/facilitator-picker';
import { Link } from '@/i18n/navigation';
import { useAdminLoad } from '../use-admin-load';
import { useAdminProblem } from '../use-admin-problem';
import { useWhen } from '../use-when';
import { CapacityForm } from './capacity-form';
import { MoveDialog, RemoveDialog } from './member-dialogs';
import { membersApi, type Member } from './members-api';
import { EmptyNote } from '@/components/empty-note';

const loadAll = async (id: string) => {
  const [group, members] = await Promise.all([loadGroup(id), membersApi.list(id)]);
  return { group, members };
};

export function MembersBoard({ groupId }: { groupId: string }) {
  const t = useTranslations('admin.members');
  const problem = useAdminProblem();
  const when = useWhen();
  const { data, error, reload } = useAdminLoad(() => loadAll(groupId));
  const [asking, setAsking] = useState<{ kind: 'move' | 'remove'; member: Member } | null>(null);
  if (error) {
    return (
      <LoadFailed message={`${t('loadFailed')} ${problem(error)}`} onRetry={() => void reload()} />
    );
  }
  if (!data) return <LoadingStatus />;
  const { group, members } = data;
  const Dialog = asking?.kind === 'move' ? MoveDialog : RemoveDialog;
  const refresh = () => void reload();

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <h1 className="page-title">{group.name}</h1>
        <p className="text-muted-foreground">
          {t('summary', { count: group.memberCount, capacity: group.capacity })}
        </p>
        <Button asChild variant="link" className="justify-self-start px-0">
          <Link href={`/groups/manage/${group.id}`}>{t('back')}</Link>
        </Button>
      </div>
      <CapacityForm key={group.version} group={group} onChanged={refresh} />
      <FacilitatorPicker group={group} onChanged={refresh} />
      <section className="grid gap-3" aria-labelledby="members-title">
        <h2 id="members-title" className="section-title">
          {t('title')}
        </h2>
        {members.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
        <ul className="grid gap-2">
          {members.map((m) => (
            <li
              key={m.userId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3"
            >
              <div className="grid min-w-0 gap-0.5">
                <p className="break-words font-medium">{m.name}</p>
                <p className="text-sm text-muted-foreground">
                  {t('joined', { when: when(m.joinedAt) })}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setAsking({ kind: 'move', member: m })}>
                  {t('move.label')}
                </Button>
                <Button variant="outline" onClick={() => setAsking({ kind: 'remove', member: m })}>
                  {t('remove.label')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {asking && (
        <Dialog
          groupId={groupId}
          member={asking.member}
          onClose={() => setAsking(null)}
          onDone={refresh}
        />
      )}
    </div>
  );
}
