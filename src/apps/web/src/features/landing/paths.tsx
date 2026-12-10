import { routing } from '@/i18n/routing';

export const localePath = (locale: string, path: string) =>
  locale === routing.defaultLocale ? path : `/${locale}${path}`;

export const img = (id: string, sizes: number[]) => ({
  src: `/assets/img/photo-${id}-960.jpg`,
  srcSet: sizes
    .map((w) => `/assets/img/photo-${id}${w === 0 ? '' : `-${w}`}.jpg ${w === 0 ? 1280 : w}w`)
    .join(', '),
});

export const ARROW = (
  <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
    <path className="m-arrow__stem" d="M1 6h8" />
    <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
  </svg>
);
