'use client';

import { useTranslations } from 'next-intl';
import { useWhen } from '../use-when';
import type { AuditEntry } from './audit-api';

export function AuditRows({ items }: { items: AuditEntry[] }) {
  const t = useTranslations('admin.audit.row');
  const when = useWhen();
  return (
    <ul className="grid gap-2">
      {items.map((e) => (
        <li key={e.id} className="grid gap-1 rounded-lg border-2 border-border bg-card p-3 text-sm">
          <p className="break-words font-medium">{e.action}</p>
          <p className="text-muted-foreground">{when(e.at)}</p>
          <p className="break-all">{t('actor', { id: e.actorId, role: e.actorRole })}</p>
          <p className="break-all">{t('target', { type: e.targetType, id: e.targetId })}</p>
          <p className="break-words text-muted-foreground">
            {t('service', { service: e.service })}
          </p>
          {e.reason && <p className="break-words">{t('reason', { reason: e.reason })}</p>}
        </li>
      ))}
    </ul>
  );
}
