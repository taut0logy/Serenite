'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { NameProblem } from './default-name';

export function NameFields({
  name,
  nameAlt,
  problem,
  onName,
  onNameAlt,
}: {
  name: string;
  nameAlt: string;
  problem: NameProblem | null;
  onName: (name: string) => void;
  onNameAlt: (nameAlt: string) => void;
}) {
  const t = useTranslations('companion.persona');
  const bad = problem !== null;
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="persona-name">{t('name')}</Label>
        <Input
          id="persona-name"
          value={name}
          maxLength={24}
          aria-invalid={bad}
          aria-describedby={bad ? 'persona-name-error' : undefined}
          onChange={(e) => onName(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="persona-name-alt">{t('nameAlt')}</Label>
        <Input
          id="persona-name-alt"
          value={nameAlt}
          maxLength={24}
          aria-invalid={bad}
          aria-describedby={bad ? 'persona-name-error' : undefined}
          onChange={(e) => onNameAlt(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">{t('nameAltHint')}</p>
      </div>
      {problem && (
        <p id="persona-name-error" role="alert" className="text-destructive">
          {t(`nameErrors.${problem}`)}
        </p>
      )}
    </div>
  );
}
