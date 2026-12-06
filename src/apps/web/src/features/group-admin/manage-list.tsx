'use client';

import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { GroupCard } from './group-card';
import { useGroupProblem } from './use-group-problem';
import { useManagedGroups } from './use-managed-groups';
import { useStaffRoles } from './use-staff-roles';

export function ManageList() {
  const t = useTranslations('groupAdmin.list');
  const problem = useGroupProblem();
  const { isAdmin } = useStaffRoles();
  const { state, load } = useManagedGroups(isAdmin);

  return (
    <div className="grid gap-6">
      {isAdmin && (
        <Button asChild size="lg" className="justify-self-start">
          <Link href="/groups/manage/new">
            <PlusIcon aria-hidden />
            {t('create')}
          </Link>
        </Button>
      )}
      {state.status === 'loading' && <LoadingStatus />}
      {state.status === 'failed' && (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(state.error)}`}
          onRetry={() => void load()}
        />
      )}
      {state.status === 'ready' && state.items.length === 0 && (
        <p>{isAdmin ? t('emptyAdmin') : t('emptyFacilitator')}</p>
      )}
      {state.status === 'ready' && state.items.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {state.items.map((g) => (
            <li key={g.id} className="grid">
              <GroupCard group={g} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
