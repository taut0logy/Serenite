'use client';

import { HandIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export function HandButton({ raised, onToggle }: { raised: boolean; onToggle: () => void }) {
  const t = useTranslations('meeting.inroom.hand');
  return (
    <Button
      variant={raised ? 'default' : 'outline'}
      size="icon"
      aria-label={raised ? t('lower') : t('raise')}
      aria-pressed={raised}
      onClick={onToggle}
    >
      <HandIcon aria-hidden />
    </Button>
  );
}
