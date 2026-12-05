import { CRISIS_RESOURCES, dialable } from '@serenite/crisis';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export function CrisisResources() {
  const t = useTranslations('assessment.crisis');
  return (
    <ul className="grid gap-3">
      {CRISIS_RESOURCES.map((r) => (
        <li key={r.id} className="grid gap-2 rounded-md border p-3">
          <p className="font-medium">{r.name}</p>
          <p className="text-sm text-muted-foreground">{r.purpose}</p>
          <p className="text-sm">{r.hours}</p>
          <Button asChild variant="outline" size="lg" className="justify-self-start">
            <a href={`tel:${dialable(r.number)}`}>{t('call', { number: r.number })}</a>
          </Button>
        </li>
      ))}
    </ul>
  );
}
