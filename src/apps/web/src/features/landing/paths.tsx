import type * as React from 'react';
import { routing } from '@/i18n/routing';
import { cn } from '@/lib/utils';

export const localePath = (locale: string, path: string) =>
  locale === routing.defaultLocale ? path : `/${locale}${path}`;

export const img = (id: string, sizes: number[]) => ({
  src: `/assets/img/photo-${id}-960.jpg`,
  srcSet: sizes
    .map((w) => `/assets/img/photo-${id}${w === 0 ? '' : `-${w}`}.jpg ${w === 0 ? 1280 : w}w`)
    .join(', '),
});

export const WRAP = 'mx-auto w-full max-w-page px-5 sm:px-8 lg:px-14';

export const BTN =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 px-6 text-base font-bold transition-[transform,box-shadow,background-color] duration-150 outline-none hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-0 active:shadow-none focus-visible:focus-ring';
export const BTN_PRIMARY = cn(
  BTN,
  'border-foreground bg-foreground text-background riso-shadow hover:shadow-[6px_6px_0_var(--shadow-ink)]',
);
export const BTN_GHOST = cn(
  BTN,
  'border-foreground bg-transparent hover:bg-accent hover:text-accent-foreground hover:shadow-[4px_4px_0_var(--foreground)]',
);
export const LINK =
  'inline-flex min-h-touch items-center font-semibold text-link underline decoration-2 decoration-link/35 underline-offset-4 transition-colors hover:decoration-link';

export function Title({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <h2
      id={id}
      className={cn(
        'font-display text-[clamp(2rem,5.2vw,3.6rem)] leading-[0.95] font-black tracking-[-0.03em] uppercase [font-stretch:122%] [overflow-wrap:anywhere] [&:lang(bn)]:leading-tight [&:lang(bn)]:tracking-normal [&:lang(bn)]:normal-case',
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function Facts({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-3">
      {items.map((item, i) => (
        <li key={item} className="flex items-start gap-3 text-[1.0625rem]">
          <span
            aria-hidden
            className={cn(
              'mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm border-2 border-ink text-xs font-black text-ink',
              ['bg-pink', 'bg-teal', 'bg-sun'][i % 3],
            )}
          >
            {i + 1}
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}
