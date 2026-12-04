'use client';

import { Button } from '@/components/ui/button';
import bn from '@/i18n/messages/bn.json';
import en from '@/i18n/messages/en.json';
import './globals.css';

const copy = [
  { lang: 'en', ...en.errors.error },
  { lang: 'bn', ...bn.errors.error },
];

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh content-center justify-items-start gap-6 p-6">
        <title>{en.metadata.title}</title>
        {copy.map(({ lang, title, description }) => (
          <section key={lang} lang={lang} className="grid max-w-prose gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-muted-foreground">{description}</p>
          </section>
        ))}
        <Button onClick={retry}>
          {copy.map(({ lang, retry: label }) => (
            <span key={lang} lang={lang}>
              {label}
            </span>
          ))}
        </Button>
      </body>
    </html>
  );
}
