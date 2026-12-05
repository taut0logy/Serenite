'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { generateDataKey } from './crypto';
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
  const [dataKey, setDataKey] = useState<ReturnType<typeof generateDataKey> | null>(null);
  const form = useForm({
    resolver: zodResolver(phraseSavedSchema(validation)),
    defaultValues: { saved: false },
  });

  if (dataKey) {
    return (
      <PassphraseFlow
        userId={userId}
        dataKey={dataKey}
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
        onSubmit={(e) => void form.handleSubmit(() => setDataKey(generateDataKey()))(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="font-medium">{t('title')}</h3>
        <p className="text-sm">{t('body')}</p>
        <FormField
          control={form.control}
          name="saved"
          render={({ field }) => (
            <FormItem>
              <div className="flex min-h-touch items-center gap-3">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <FormLabel className="flex-1 py-2">{t('confirm')}</FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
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
