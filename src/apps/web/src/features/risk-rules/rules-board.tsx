'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import type { DraftRow } from './draft-table';
import { DraftEditor } from './draft-editor';
import type { RuleSet } from './rules-api';
import { RuleSetCard } from './rule-set-card';
import { useRuleSets } from './use-rule-sets';

export function RulesBoard() {
  const t = useTranslations('riskRules');
  const { sets, failed, load } = useRuleSets();
  const [editing, setEditing] = useState<{ from: number; rows: DraftRow[] } | null>(null);

  if (failed) return <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />;
  if (!sets) return <LoadingStatus />;
  const start = (s: RuleSet) => setEditing({ from: s.version, rows: s.entries });
  return (
    <div className="grid gap-4">
      {editing && (
        <DraftEditor
          key={editing.from}
          initial={editing.rows}
          from={editing.from}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {sets.map((s) => (
        <RuleSetCard key={s.version} set={s} onEdit={() => start(s)} onSigned={() => void load()} />
      ))}
    </div>
  );
}
