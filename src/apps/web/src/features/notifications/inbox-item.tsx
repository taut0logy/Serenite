import { notificationPath } from '@serenite/contracts';
import { useFormatter, useNow, useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { announcementText, notificationKey } from './notification-text';
import type { InboxItem as Item } from './notifications-api';

export function InboxItem({ item, onOpen }: { item: Item; onOpen: (item: Item) => void }) {
  const t = useTranslations('notifications');
  const format = useFormatter();
  const now = useNow();
  const locale = useLocale();
  const unread = item.readAt === null;
  const announcement = item.announcement ? announcementText(item.announcement, locale) : null;
  return (
    <li>
      <Link
        href={notificationPath(item.kind, item.ref)}
        onClick={() => onOpen(item)}
        className={cn(
          'flex min-h-touch items-start gap-3 rounded-lg border-2 border-border p-4 transition-[transform,border-color] hover:-translate-y-0.5 hover:border-foreground focus-visible:focus-ring',
          unread && 'border-foreground bg-card riso-shadow',
        )}
      >
        {unread && <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />}
        <span className="grid min-w-0 gap-1">
          <span className={cn('break-words', unread && 'font-semibold')}>
            {announcement?.title || t(notificationKey(item.kind))}
          </span>
          {announcement?.body && (
            <span className="whitespace-pre-line break-words text-sm">{announcement.body}</span>
          )}
          <span className="text-sm text-muted-foreground">
            {format.relativeTime(new Date(item.createdAt), now)}
            {unread && <span className="sr-only"> {t('unread')}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}
