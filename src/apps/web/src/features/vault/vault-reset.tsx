'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ConfirmCheckbox } from '@/components/confirm-checkbox';
import { Form } from '@/components/ui/form';
import { generateMasterKey, type Bytes } from '@serenite/crypto';
import { PassphraseFlow } from './passphrase-flow';
import { phraseSavedSchema } from './schemas';

export function VaultReset({
  userId,
  version,
  onSaved,
  onStale,
  onCancel,
}: {
  userId: string;
  version: number;
  onSaved: () => void;
  onStale: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('vault.reset');
  const account = useTranslations('account');
  const validation = useTranslations('auth.validation');
  const [masterKey, setMasterKey] = useState<Bytes | null>(null);
  const form = useForm({
    resolver: zodResolver(phraseSavedSchema(validation)),
    defaultValues: { saved: false },
  });

  if (masterKey) {
    return (
      <PassphraseFlow
        userId={userId}
        masterKey={masterKey}
        version={version + 1}
        onSaved={onSaved}
        onStale={onStale}
      />
    );
  }
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(() => setMasterKey(generateMasterKey()))(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="section-title">{t('title')}</h3>
        <p className="text-sm">{t('body')}</p>
        <ConfirmCheckbox name="saved" label={t('confirm')} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="destructive">
            {t('submit')}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {account('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
