import type { NotificationKind } from '@serenite/contracts';
import { layoutEmail, type RenderedEmail } from './templates.js';

export type Locale = 'en' | 'bn';

// bn strings await native-speaker review.
const COPY: Record<
  Locale,
  {
    lines: Record<NotificationKind, string>;
    link: string;
    hello: (name: string) => string;
    outro: string;
  }
> = {
  en: {
    lines: {
      session_reminder_24h: 'You have a group session coming up',
      session_reminder_15m: 'Your group session starts soon',
      session_live: 'Your group session is starting now',
      reassess_due: 'It is time for your Serenite check-in',
      support_request: 'You have a new message on Serenite',
      support_message: 'You have a new message on Serenite',
      support_claimed: 'You have a new message on Serenite',
      support_reply: 'You have a new message on Serenite',
      rematch_proposed: 'You have a new suggestion on Serenite',
      announcement: 'You have a new announcement on Serenite',
      removed_by_staff: 'The support team removed you from your group',
      moved_by_staff: 'The support team moved you to a different group',
    },
    link: 'Open Serenite',
    hello: (name) => `Hi ${name},`,
    outro: 'You can change which notifications you get in your notification settings.',
  },
  bn: {
    lines: {
      session_reminder_24h: 'আপনার একটি গ্রুপ সেশন আসছে',
      session_reminder_15m: 'আপনার গ্রুপ সেশন শীঘ্রই শুরু হচ্ছে',
      session_live: 'আপনার গ্রুপ সেশন এখন শুরু হচ্ছে',
      reassess_due: 'আপনার সেরেনাইট চেক-ইনের সময় হয়েছে',
      support_request: 'সেরেনাইটে আপনার একটি নতুন বার্তা আছে',
      support_message: 'সেরেনাইটে আপনার একটি নতুন বার্তা আছে',
      support_claimed: 'সেরেনাইটে আপনার একটি নতুন বার্তা আছে',
      support_reply: 'সেরেনাইটে আপনার একটি নতুন বার্তা আছে',
      rematch_proposed: 'সেরেনাইটে আপনার জন্য একটি নতুন পরামর্শ আছে',
      announcement: 'সেরেনাইটে আপনার একটি নতুন ঘোষণা আছে',
      removed_by_staff: 'সাপোর্ট টিম আপনাকে আপনার গ্রুপ থেকে সরিয়েছে',
      moved_by_staff: 'সাপোর্ট টিম আপনাকে অন্য একটি গ্রুপে সরিয়েছে',
    },
    link: 'সেরেনাইট খুলুন',
    hello: (name) => `হ্যালো ${name},`,
    outro: 'কোন বিজ্ঞপ্তি পাবেন তা আপনি বিজ্ঞপ্তি সেটিংসে বদলাতে পারেন।',
  },
};

const TITLE = 'Serenite';

export function localePath(locale: Locale, path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('path must start with one /');
  return locale === 'bn' ? `/bn${path}` : path;
}

export function renderNotificationEmail(
  kind: NotificationKind,
  locale: Locale,
  link: string,
  name: string,
): RenderedEmail {
  const c = COPY[locale];
  const line = c.lines[kind];
  return layoutEmail(
    c.hello(name),
    { intro: line, links: [{ label: c.link, url: link }], outro: c.outro },
    line,
  );
}

export interface AnnouncementText {
  title: Record<Locale, string>;
  body: Record<Locale, string>;
}

export function renderAnnouncementEmail(
  a: AnnouncementText,
  locale: Locale,
  link: string,
  name: string,
): RenderedEmail {
  const c = COPY[locale];
  return layoutEmail(
    c.hello(name),
    { intro: a.body[locale], links: [{ label: c.link, url: link }], outro: c.outro },
    a.title[locale],
  );
}

export function renderPush(
  kind: NotificationKind,
  locale: Locale,
  path: string,
): { title: string; body: string; url: string; tag: string } {
  return { title: TITLE, body: COPY[locale].lines[kind], url: localePath(locale, path), tag: kind };
}
