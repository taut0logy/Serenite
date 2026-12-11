'use client';

import { DownloadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAdminProblem } from '../use-admin-problem';
import { PagedFooter } from '../paged-footer';
import { useDebounced } from '../use-debounced';
import { usePagedList } from '../use-paged-list';
import { AuditRows } from './audit-rows';
import { auditApi, type AuditFilter } from './audit-api';
import { EmptyNote } from '@/components/empty-note';

const FIELDS = ['actor', 'target', 'action', 'service'] as const;

const dayStart = (day: string) => (day ? new Date(`${day}T00:00:00`).toISOString() : '');
const dayEnd = (day: string) => (day ? new Date(`${day}T23:59:59.999`).toISOString() : '');

export function AuditBoard() {
  const t = useTranslations('admin.audit');
  const problem = useAdminProblem();
  const [text, setText] = useState<Record<(typeof FIELDS)[number], string>>({
    actor: '',
    target: '',
    action: '',
    service: '',
  });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const badRange = Boolean(from && to && from > to);
  const filter: AuditFilter = {
    ...(text.actor.trim() && { actor: text.actor.trim() }),
    ...(text.target.trim() && { target: text.target.trim() }),
    ...(text.action.trim() && { action: text.action.trim() }),
    ...(text.service.trim() && { service: text.service.trim() }),
    ...(!badRange && from && { from: dayStart(from) }),
    ...(!badRange && to && { to: dayEnd(to) }),
  };
  const { items, hasMore, failed, more, load, loadMore } = usePagedList(
    auditApi.list,
    useDebounced(filter),
  );

  const download = async () => {
    setExportError(null);
    try {
      const url = URL.createObjectURL(await auditApi.csv(filter));
      const link = Object.assign(document.createElement('a'), { href: url, download: 'audit.csv' });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setExportError(problem(error));
    }
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <div key={f} className="grid gap-1.5">
            <Label htmlFor={`audit-${f}`}>{t(`filters.${f}`)}</Label>
            <Input
              id={`audit-${f}`}
              value={text[f]}
              onChange={(e) => setText((current) => ({ ...current, [f]: e.target.value }))}
            />
          </div>
        ))}
        <div className="grid gap-1.5">
          <Label htmlFor="audit-from">{t('filters.from')}</Label>
          <Input
            id="audit-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-to">{t('filters.to')}</Label>
          <Input id="audit-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div className="grid justify-items-start gap-2">
        <Button variant="outline" disabled={badRange} onClick={() => void download()}>
          <DownloadIcon aria-hidden />
          {t('export')}
        </Button>
        {badRange && (
          <p role="alert" className="error-text">
            {t('rangeInvalid')}
          </p>
        )}
        {exportError && (
          <p role="alert" className="error-text">
            {exportError}
          </p>
        )}
      </div>
      {failed && <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />}
      {!failed && !items && <LoadingStatus />}
      {items && items.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {items && items.length > 0 && <AuditRows items={items} />}
      <PagedFooter hasMore={hasMore} more={more} onMore={() => void loadMore()} />
    </div>
  );
}
