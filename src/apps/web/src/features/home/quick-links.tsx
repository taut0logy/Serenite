import {
  ArrowUpRightIcon,
  BookHeartIcon,
  LifeBuoyIcon,
  MessageCircleHeartIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/diary', key: 'diary', icon: BookHeartIcon, tone: 'bg-sun' },
  { href: '/companion', key: 'companion', icon: MessageCircleHeartIcon, tone: 'bg-teal' },
  { href: '/support', key: 'support', icon: LifeBuoyIcon, tone: 'bg-pink' },
] as const;

export function QuickLinks() {
  const t = useTranslations('dashboard.links');
  return (
    <section aria-labelledby="links-title" className="grid gap-4">
      <h2 id="links-title" className="section-title">
        {t('title')}
      </h2>
      <ul className="grid gap-3 md:grid-cols-3">
        {LINKS.map(({ href, key, icon: Icon, tone }) => (
          <li key={key} className="grid">
            <Link
              href={href}
              className={cn(
                'halftone group grid gap-6 rounded-lg border-2 border-ink p-5 text-ink transition-[transform,box-shadow] duration-200 outline-none hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--foreground)] focus-visible:focus-ring',
                tone,
              )}
            >
              <span className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-sm border-2 border-ink bg-paper">
                  <Icon aria-hidden className="size-5" />
                </span>
                <ArrowUpRightIcon
                  aria-hidden
                  className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </span>
              <span className="grid gap-1">
                <span className="font-display text-xl font-black [font-stretch:112%]">
                  {t(`${key}.title`)}
                </span>
                <span>{t(`${key}.body`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
