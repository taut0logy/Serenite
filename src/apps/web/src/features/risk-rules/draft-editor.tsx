'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ExpiredNotice } from '../diary/expired-notice';
import { isExpired, useAssistantProblem } from '../companion/use-assistant-problem';
import { addRow, checkDraft, LANGS, LEVELS, type DraftRow } from './draft-table';
import { rulesApi } from './rules-api';

export function DraftEditor({
  initial,
  from,
  onClose,
  onSaved,
}: {
  initial: DraftRow[];
  from: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('riskRules');
  const p = useTranslations('assistantProblems');
  const problem = useAssistantProblem();
  const [rows, setRows] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const patch = (i: number, change: Partial<DraftRow>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const save = async () => {
    setFailure(null);
    setExpired(false);
    const checked = checkDraft(rows);
    if (!checked.ok) {
      const issue = t(`table.issues.${checked.issue}`);
      return setFailure(
        checked.row === null ? issue : t('table.row', { row: checked.row + 1, issue }),
      );
    }
    setSaving(true);
    try {
      await rulesApi.createDraft(checked.entries);
      toast.success(t('table.saved'));
      onSaved();
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else setFailure(problem(cause));
    }
    setSaving(false);
  };

  return (
    <section
      className="grid gap-4 rounded-lg border-2 border-border bg-card p-4"
      aria-labelledby="draft-title"
    >
      <div className="grid gap-1">
        <h2 id="draft-title" className="section-title">
          {t('table.title')} ({t('version', { version: from })})
        </h2>
        <p className="text-sm text-muted-foreground">{t('table.hint')}</p>
      </div>
      <ul className="grid gap-3">
        {rows.map((r, i) => (
          <li
            key={r.id}
            className="grid gap-2 rounded-lg border-2 border-border bg-card p-3 md:grid-cols-[1fr_12rem_8rem_auto] md:items-end"
          >
            <label className="grid gap-1 text-sm">
              {t('table.phrase')}
              <Input
                value={r.pattern}
                maxLength={200}
                onChange={(e) => patch(i, { pattern: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {t('table.level')}
              <NativeSelect
                value={r.level}
                onChange={(e) => patch(i, { level: Number(e.target.value) as DraftRow['level'] })}
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {t(`levels.${l}`)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1 text-sm">
              {t('table.language')}
              <NativeSelect
                value={r.lang}
                onChange={(e) => patch(i, { lang: e.target.value as DraftRow['lang'] })}
              >
                {LANGS.map((l) => (
                  <option key={l} value={l}>
                    {t(`langs.${l}`)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <Button variant="outline" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              {t('table.remove')}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() => setRows(addRow(rows))}
      >
        {t('table.add')}
      </Button>
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
      {failure && (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={saving} onClick={() => void save()}>
          {saving ? t('table.saving') : t('table.save')}
        </Button>
        <Button size="lg" variant="outline" disabled={saving} onClick={onClose}>
          {t('table.cancel')}
        </Button>
      </div>
    </section>
  );
}
