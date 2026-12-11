'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Link } from '@/i18n/navigation';
import { useDebounced } from '../use-debounced';
import { PagedFooter } from '../paged-footer';
import { usePagedList } from '../use-paged-list';
import { useWhen } from '../use-when';
import { ROLES, STATUSES, usersApi, type Role, type Status, type UserFilter } from './users-api';
import { EmptyNote } from '@/components/empty-note';

export function UserList() {
  const t = useTranslations('admin.users');
  const when = useWhen();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [status, setStatus] = useState<Status | ''>('');
  const filter: UserFilter = {
    ...(q.trim() && { q: q.trim() }),
    ...(role && { role }),
    ...(status && { status }),
  };
  const { items, hasMore, failed, more, load, loadMore } = usePagedList(
    usersApi.list,
    useDebounced(filter),
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="grid gap-1.5">
          <Label htmlFor="user-q">{t('search')}</Label>
          <Input id="user-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="user-role">{t('role')}</Label>
          <NativeSelect
            id="user-role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role | '')}
          >
            <option value="">{t('any')}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="user-status">{t('status')}</Label>
          <NativeSelect
            id="user-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Status | '')}
          >
            <option value="">{t('any')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`statuses.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {failed && <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />}
      {!failed && !items && <LoadingStatus />}
      {items && items.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {items && items.length > 0 && (
        <ul className="grid gap-2">
          {items.map((u) => (
            <li key={u.id}>
              <Link
                href={`/admin/users/${encodeURIComponent(u.id)}`}
                className="grid gap-1 rounded-lg border-2 border-border p-3 hover:bg-accent focus-visible:focus-ring"
              >
                <span className="break-words font-medium">{u.name}</span>
                <span className="break-all text-sm text-muted-foreground">{u.email}</span>
                <span className="flex flex-wrap gap-2 text-sm">
                  <span className="rounded-sm border-2 border-foreground px-2 py-0.5">
                    {t(`statuses.${u.status}`)}
                  </span>
                  {u.roles.map((r) => (
                    <span key={r} className="rounded-sm border-2 border-foreground px-2 py-0.5">
                      {t(`roles.${r}`)}
                    </span>
                  ))}
                </span>
                <span className="text-sm text-muted-foreground">
                  {u.lastSignInAt
                    ? t('lastSignIn', { when: when(u.lastSignInAt) })
                    : t('neverSignedIn')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PagedFooter hasMore={hasMore} more={more} onMore={() => void loadMore()} />
    </div>
  );
}
