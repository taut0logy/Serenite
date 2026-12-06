import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { domainLabelKeys } from './domain-labels';
import { GroupFacts } from './group-facts';
import type { GroupView } from './groups-api';

export function GroupCard({ group, reasons }: { group: GroupView; reasons?: string[] }) {
  const t = useTranslations('groups');
  const labels = reasons ? domainLabelKeys(reasons) : [];
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle asChild>
          <h3 className="text-lg [overflow-wrap:anywhere]">{group.name}</h3>
        </CardTitle>
        {group.isMember && <p className="text-sm font-medium">{t('member')}</p>}
      </CardHeader>
      <CardContent className="grid gap-3">
        {labels.length > 0 && (
          <p className="text-sm">
            {t('reasons', { list: labels.map((key) => t(key)).join(', ') })}
          </p>
        )}
        <GroupFacts group={group} />
        <Button asChild variant="outline" className="justify-self-start">
          <Link href={`/groups/${group.id}`}>{t('view')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
