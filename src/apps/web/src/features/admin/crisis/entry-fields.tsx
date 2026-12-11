'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { KINDS, type EntryDraft, type EntryIssue, type Kind } from './entry-form';

type TextField = 'nameEn' | 'nameBn' | 'number' | 'hours' | 'noteEn' | 'noteBn';
const TEXT: TextField[] = ['nameEn', 'nameBn', 'number', 'hours', 'noteEn', 'noteBn'];

export function EntryFields({
  index,
  draft,
  issues,
  onChange,
  onRemove,
}: {
  index: number;
  draft: EntryDraft;
  issues: EntryIssue[];
  onChange: (next: EntryDraft) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('admin.crisis');
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-lg border-2 border-border bg-card p-3">
      <legend className="px-1 text-sm font-medium">{t('form.entry', { index: index + 1 })}</legend>
      <div className="grid gap-1.5">
        <Label htmlFor={`kind-${index}`}>{t('form.kind')}</Label>
        <NativeSelect
          id={`kind-${index}`}
          value={draft.kind}
          onChange={(e) => onChange({ ...draft, kind: e.target.value as Kind })}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kinds.${k}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {TEXT.map((field) => {
          const bad = issues.includes(field);
          return (
            <div key={field} className="grid content-start gap-1.5">
              <Label htmlFor={`${field}-${index}`}>{t(`form.${field}`)}</Label>
              <Input
                id={`${field}-${index}`}
                value={draft[field]}
                aria-invalid={bad || undefined}
                aria-describedby={bad ? `${field}-${index}-issue` : undefined}
                inputMode={field === 'number' ? 'tel' : undefined}
                lang={field.endsWith('Bn') ? 'bn' : undefined}
                onChange={(e) => onChange({ ...draft, [field]: e.target.value })}
              />
              {bad && (
                <p id={`${field}-${index}-issue`} role="alert" className="text-sm text-destructive">
                  {t(`issues.${field}`)}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <Button variant="outline" className="justify-self-start" onClick={onRemove}>
        {t('form.remove')}
      </Button>
    </fieldset>
  );
}
