import type { EmailRequest } from './email-request.js';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escape = (s: string): string => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

export function safeLink(raw: string, devOrigin: string | undefined): string {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.origin !== devOrigin) {
    throw new Error(`refusing to email a link with origin ${url.origin}`);
  }
  if (url.username || url.password) throw new Error('refusing to email a link with credentials');
  return url.href;
}

export interface Body {
  subject: string;
  intro: string;
  links: { label: string; url: string }[];
  outro: string;
}

function body(req: EmailRequest, link: (raw: string) => string): Body {
  switch (req.template) {
    case 'verify-email':
      return {
        subject: 'Verify your email for Serenite',
        intro: 'Confirm your email address to finish creating your Serenite account.',
        links: [{ label: 'Verify email', url: link(req.url) }],
        outro: 'The link expires in 24 hours. If you did not sign up, ignore this email.',
      };
    case 'reset-password':
      return {
        subject: 'Reset your Serenite password',
        intro: 'Someone asked to reset the password for your Serenite account.',
        links: [{ label: 'Reset password', url: link(req.url) }],
        outro: 'The link expires in 1 hour. If this was not you, ignore this email.',
      };
    case 'account-exists':
      return {
        subject: 'You already have a Serenite account',
        intro: 'Someone tried to sign up with this email, but an account already exists.',
        links: [
          { label: 'Sign in', url: link(req.signInUrl) },
          { label: 'Reset password', url: link(req.resetUrl) },
        ],
        outro: 'If this was not you, no action is needed.',
      };
    case 'change-email-verify':
      return {
        subject: 'Confirm your new email / নতুন ইমেইল নিশ্চিত করুন',
        intro:
          'Confirm this address to use it for your Serenite account. এই ঠিকানা আপনার সেরেনাইট অ্যাকাউন্টে ব্যবহার করতে নিশ্চিত করুন।',
        links: [{ label: 'Confirm email / নিশ্চিত করুন', url: link(req.url) }],
        outro:
          'The link expires in 24 hours. If you did not ask for this, ignore this email. লিংকটি ২৪ ঘণ্টা পর্যন্ত কার্যকর। আপনি না চেয়ে থাকলে উপেক্ষা করুন।',
      };
    case 'email-changed-notice':
      return {
        subject: 'Your Serenite email was changed / আপনার ইমেইল পরিবর্তন হয়েছে',
        intro: `The email on your Serenite account was changed to ${req.newEmail}. আপনার সেরেনাইট অ্যাকাউন্টের ইমেইল পরিবর্তন করে ${req.newEmail} করা হয়েছে।`,
        links: [],
        outro:
          'If this was not you, contact support right away. আপনি না করে থাকলে এখনই সাপোর্টে জানান।',
      };
    case 'two-factor-reset':
      return {
        subject: 'Your two-step sign-in was reset / টু-স্টেপ সাইন-ইন রিসেট হয়েছে',
        intro:
          'An administrator reset two-step sign-in on your account. Set it up again in your settings. আপনার অ্যাকাউন্টে টু-স্টেপ সাইন-ইন রিসেট করা হয়েছে। সেটিংসে আবার চালু করুন।',
        links: [],
        outro: 'If this is unexpected, contact support. এটি অপ্রত্যাশিত হলে সাপোর্টে জানান।',
      };
    case 'account-suspended':
      return {
        subject: 'Your account is suspended / আপনার অ্যাকাউন্ট স্থগিত করা হয়েছে',
        intro:
          'Your Serenite account has been suspended and you are signed out. আপনার সেরেনাইট অ্যাকাউন্ট স্থগিত করা হয়েছে এবং আপনাকে সাইন-আউট করা হয়েছে।',
        links: [],
        outro: 'If you think this is a mistake, contact support. ভুল মনে হলে সাপোর্টে যোগাযোগ করুন।',
      };
  }
}

export function layoutEmail(
  greeting: string,
  b: Omit<Body, 'subject'>,
  subject: string,
): RenderedEmail {
  const html = [
    `<p>${escape(greeting)}</p>`,
    `<p>${escape(b.intro)}</p>`,
    ...b.links.map((l) => `<p><a href="${escape(l.url)}">${escape(l.label)}</a></p>`),
    `<p>${escape(b.outro)}</p>`,
  ].join('\n');
  const text = [greeting, b.intro, ...b.links.map((l) => `${l.label}: ${l.url}`), b.outro].join(
    '\n\n',
  );
  return { subject, html, text };
}

export function renderEmail(req: EmailRequest, _locale: 'en', devOrigin?: string): RenderedEmail {
  const b = body(req, (raw) => safeLink(raw, devOrigin));
  return layoutEmail(`Hi ${req.name},`, b, b.subject);
}
