import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { ADMIN_TABS } from './admin-tabs';

export function AdminOverview() {
  const t = useTranslations('admin');
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('overview.title')}</h1>
        <p className="text-muted-foreground">{t('overview.description')}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ADMIN_TABS.filter((tab) => tab.href !== '/admin').map(({ href, label }) => (
          <li key={href}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle asChild>
                  <h2 className="text-lg">
                    <Link href={href} className="hover:underline focus-visible:focus-ring">
                      {t(`nav.${label}`)}
                    </Link>
                  </h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground">
                {t(`overview.cards.${label}`)}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
