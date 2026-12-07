import { notificationPath } from '@serenite/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { notificationKey } from './notification-text';
import type { InboxItem as Item } from './notifications-api';

export function InboxItem({ item, onOpen }: { item: Item; onOpen: (item: Item) => void }) {
  const t = useTranslations('notifications');
  const format = useFormatter();
  const unread = item.readAt === null;
  return (
    <li>
      <Link
        href={notificationPath(item.kind, item.ref)}
        onClick={() => onOpen(item)}
        className={cn(
          'flex min-h-touch items-start gap-3 rounded-lg border p-4 hover:bg-muted focus-visible:focus-ring',
          unread && 'border-primary bg-muted/50',
        )}
      >
        {unread && <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />}
        <span className="grid min-w-0 gap-1">
          <span className={cn('break-words', unread && 'font-semibold')}>
            {t(notificationKey(item.kind))}
          </span>
          <span className="text-sm text-muted-foreground">
            {format.relativeTime(new Date(item.createdAt))}
            {unread && <span className="sr-only"> {t('unread')}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}
