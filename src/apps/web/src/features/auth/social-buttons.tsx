'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { getPathname } from '@/i18n/navigation';
import { authClient } from './auth-client';
import { settle } from './problem';
import type { SocialProvider } from './social-providers';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';

export function SocialButtons({ providers }: { providers: SocialProvider[] }) {
  const t = useTranslations('auth.social');
  const problem = useProblemMessage();
  const locale = useLocale();
  const { target, carry } = useNext();
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  if (providers.length === 0) return null;

  const start = async (provider: SocialProvider) => {
    if (pending) return;
    setPending(provider);
    setFailure(null);
    const { error } = await settle(() =>
      authClient.signIn.social({
        provider,
        callbackURL: getPathname({ href: target, locale }),
        errorCallbackURL: getPathname({ href: carry('/sign-in'), locale }),
      }),
    );
    if (error) {
      setPending(null);
      setFailure(problem(error));
    }
  };

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        {providers.map((p) => (
          <Button
            key={p}
            type="button"
            variant="outline"
            disabled={pending !== null}
            onClick={() => void start(p)}
          >
            {pending === p ? t('redirecting') : t('continue', { provider: t(`names.${p}`) })}
          </Button>
        ))}
      </div>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <p className="text-center text-sm text-muted-foreground">{t('or')}</p>
    </div>
  );
}
