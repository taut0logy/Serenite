import { expect } from '@playwright/test';

const MAILPIT = process.env['MAILPIT_URL'] ?? 'http://127.0.0.1:8025';

type Summary = { ID: string; Subject: string; Created: string };

async function messagesTo(email: string): Promise<Summary[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  const { messages } = (await res.json()) as { messages: Summary[] | null };
  return [...(messages ?? [])].sort((a, b) => b.Created.localeCompare(a.Created));
}

export async function mailCount(email: string, subject: RegExp): Promise<number> {
  return (await messagesTo(email)).filter((m) => subject.test(m.Subject)).length;
}

export async function mailedLink(email: string, subject: RegExp, link: RegExp): Promise<string> {
  let found = '';
  await expect
    .poll(
      async () => {
        const match = (await messagesTo(email)).find((m) => subject.test(m.Subject));
        if (!match) return '';
        const res = await fetch(`${MAILPIT}/api/v1/message/${match.ID}`);
        const { Text } = (await res.json()) as { Text: string };
        found = Text.match(link)?.[0].replace(/&amp;/g, '&') ?? '';
        return found;
      },
      { message: `mail to ${email} matching ${String(subject)}`, timeout: 30_000 },
    )
    .not.toBe('');
  return found;
}

export const verifyLink = (email: string) =>
  mailedLink(email, /verify/i, /https?:\/\/[^\s"<>]*verify-email[^\s"<>]*/);

export const resetLink = (email: string) =>
  mailedLink(email, /reset/i, /https?:\/\/[^\s"<>]*reset-password[^\s"<>]*/);

export async function mailText(email: string, subject: RegExp): Promise<string> {
  let text = '';
  await expect
    .poll(
      async () => {
        const match = (await messagesTo(email)).find((m) => subject.test(m.Subject));
        if (!match) return '';
        const res = await fetch(`${MAILPIT}/api/v1/message/${match.ID}`);
        text = ((await res.json()) as { Text: string }).Text;
        return text;
      },
      { message: `mail to ${email} matching ${String(subject)}`, timeout: 30_000 },
    )
    .not.toBe('');
  return text;
}
