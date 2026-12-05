import { useTranslations } from 'next-intl';
import type { SaveState } from './assessment-machine';

export function SaveStatus({ state }: { state: SaveState }) {
  const t = useTranslations('assessment.save');
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {t(state)}
    </p>
  );
}
