import { ArrowRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { domainLabelKeys } from './domain-labels';
import { GroupFacts } from './group-facts';
import type { GroupView } from './groups-api';
import { cn } from '@/lib/utils';

export function GroupCard({ group, reasons }: { group: GroupView; reasons?: string[] }) {
  const t = useTranslations('groups');
  const labels = reasons ? domainLabelKeys(reasons) : [];
  return (
    <Card
      className={cn(
        'min-w-0 transition-transform duration-200 hover:-translate-y-0.5',
        labels.length > 0 && 'shadow-[6px_6px_0_var(--color-teal)]',
      )}
    >
      <CardHeader className="gap-2">
        {group.isMember && (
          <p className="inline-flex min-h-7 w-fit items-center rounded-sm border-2 border-ink bg-pink px-2.5 text-sm font-bold text-ink">
            {t('member')}
          </p>
        )}
        <CardTitle
          asChild
          className="font-display text-2xl leading-tight font-black [overflow-wrap:anywhere] [font-stretch:112%]"
        >
          <h3>{group.name}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid flex-1 content-start gap-4">
        {labels.length > 0 && (
          <p className="rounded-sm border-2 border-ink bg-sun px-3 py-2 text-sm font-semibold text-ink">
            {t('reasons', { list: labels.map((key) => t(key)).join(', ') })}
          </p>
        )}
        <GroupFacts group={group} />
        <Button asChild variant="outline" className="mt-auto justify-self-start">
          <Link href={`/groups/${group.id}`}>
            {t('view')}
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
