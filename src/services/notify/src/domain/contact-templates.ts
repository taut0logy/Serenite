import type { DeliverMessage } from '@serenite/contracts';
import { dialable } from '@serenite/crisis';
import { packageEntries, validEntries, type CrisisEntry, type Locale } from './crisis-version.js';
import { layoutEmail, safeLink, type RenderedEmail } from './templates.js';

const COPY = {
  en: {
    inviteSubject: 'You were asked to be a trusted contact on Serenite',
    invite: (who: string) => `${who} would like you to be a trusted contact for them on Serenite.`,
    inviteOutro: 'If you do not know this person, ignore this message.',
    open: 'Open the invitation',
    alertSubject: 'Someone who trusts you may need support now',
    alert: (who: string) =>
      `${who} named you as someone they trust. They may need support now. Please reach out to them.`,
    numbers: 'If it is an emergency, these numbers can help:',
    hello: 'Hello,',
  },
  bn: {
    inviteSubject: 'সেরেনাইটে আপনাকে বিশ্বস্ত যোগাযোগ হতে অনুরোধ করা হয়েছে',
    invite: (who: string) => `${who} সেরেনাইটে আপনাকে তাঁর বিশ্বস্ত যোগাযোগ হিসেবে চান।`,
    inviteOutro: 'আপনি এই ব্যক্তিকে না চিনলে এই বার্তা উপেক্ষা করুন।',
    open: 'আমন্ত্রণ খুলুন',
    alertSubject: 'আপনাকে যিনি বিশ্বাস করেন তাঁর এখন সহায়তা লাগতে পারে',
    alert: (who: string) =>
      `${who} আপনাকে বিশ্বস্ত মানুষ হিসেবে উল্লেখ করেছেন। তাঁর এখন সহায়তা লাগতে পারে। অনুগ্রহ করে তাঁর সঙ্গে যোগাযোগ করুন।`,
    numbers: 'জরুরি অবস্থায় এই নম্বরগুলো সাহায্য করতে পারে:',
    hello: 'হ্যালো,',
  },
} as const;

const numbers = (entries: CrisisEntry[], locale: Locale): string =>
  entries
    .filter((r) => r.kind !== 'health')
    .map((r) => `${r.name[locale]}: ${dialable(r.number)}`)
    .join('; ');

export function renderContactMessage(
  msg: DeliverMessage,
  devOrigin?: string,
  entries: CrisisEntry[] = packageEntries(),
): RenderedEmail {
  const list = validEntries(entries) ?? packageEntries();
  const c = COPY[msg.locale];
  const who = msg.params.senderName;
  if (msg.template === 'contact_alert') {
    const outro = `${c.numbers} ${numbers(list, msg.locale)}`;
    return layoutEmail(c.hello, { intro: c.alert(who), links: [], outro }, c.alertSubject);
  }
  if (!msg.params.link) throw new Error('invite needs a link');
  const url = safeLink(msg.params.link, devOrigin);
  return layoutEmail(
    c.hello,
    { intro: c.invite(who), links: [{ label: c.open, url }], outro: c.inviteOutro },
    c.inviteSubject,
  );
}
