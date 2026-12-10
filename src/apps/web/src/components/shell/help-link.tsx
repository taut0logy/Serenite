import { HeartHandshakeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export function HelpLink({ className }: { className?: string }) {
  const t = useTranslations('shell');
  return (
    <Link
      href="/help"
      className={cn(
        'inline-flex min-h-touch items-center gap-2 rounded-lg px-3 text-sm font-medium text-destructive outline-none hover:bg-destructive/8 focus-visible:focus-ring',
        className,
      )}
    >
      <HeartHandshakeIcon aria-hidden className="size-4" />
      {t('help')}
    </Link>
  );
}
