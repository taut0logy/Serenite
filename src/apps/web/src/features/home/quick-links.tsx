import {
  ArrowUpRightIcon,
  BookHeartIcon,
  LifeBuoyIcon,
  MessageCircleHeartIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

const LINKS = [
  { href: '/diary', key: 'diary', icon: BookHeartIcon },
  { href: '/companion', key: 'companion', icon: MessageCircleHeartIcon },
  { href: '/support', key: 'support', icon: LifeBuoyIcon },
] as const;

export function QuickLinks() {
  const t = useTranslations('dashboard.links');
  return (
    <section aria-labelledby="links-title" className="grid gap-4">
      <h2 id="links-title" className="text-2xl">
        {t('title')}
      </h2>
      <ul className="grid gap-3 md:grid-cols-3">
        {LINKS.map(({ href, key, icon: Icon }) => (
          <li key={key} className="grid">
            <Link
              href={href}
              className="group grid gap-6 rounded-2xl border bg-card p-5 transition-[transform,border-color] duration-200 outline-none hover:-translate-y-0.5 hover:border-foreground/25 focus-visible:focus-ring"
            >
              <span className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
                  <Icon aria-hidden className="size-5" />
                </span>
                <ArrowUpRightIcon
                  aria-hidden
                  className="size-5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </span>
              <span className="grid gap-1">
                <span className="text-lg font-medium">{t(`${key}.title`)}</span>
                <span className="text-muted-foreground">{t(`${key}.body`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
