'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Form } from '@/components/ui/form';
import { authClient } from '@/features/auth/auth-client';
import { FormError } from '@/features/auth/form-error';
import { settleAuthed } from '@/features/auth/unauthorized';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { AccountSection } from './account-section';
import { latestBirth, profileSchema, type ProfileValues } from './schemas';

export function ProfileSection({
  user,
}: {
  user: { name: string; email: string; dateOfBirth?: Date | string | null };
}) {
  const t = useTranslations('account.profile');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema(validation)),
    defaultValues: {
      name: user.name,
      dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth).toISOString().slice(0, 10) : '',
    },
  });

  const onSubmit = async ({ name, dateOfBirth }: ProfileValues) => {
    const { error } = await settleAuthed(() =>
      authClient.$fetch('/update-user', {
        method: 'POST',
        body: { name, dateOfBirth: dateOfBirth || null },
      }),
    );
    if (error) return form.setError('root', { message: problem(error) });
    toast.success(t('saved'));
    form.reset({ name, dateOfBirth });
  };

  return (
    <AccountSection title={t('title')} description={t('description')}>
      <p className="text-sm">
        <span className="text-muted-foreground">{t('email')}: </span>
        <span className="break-all">{user.email}</span>
      </p>
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <TextField name="name" label={t('name')} autoComplete="name" maxLength={100} />
          <TextField
            name="dateOfBirth"
            label={t('dateOfBirth')}
            type="date"
            autoComplete="bday"
            min="1900-01-01"
            max={latestBirth()}
          />
          <p className="text-sm text-muted-foreground">{t('dobHint')}</p>
          <SubmitButton label={t('save')} pendingLabel={common('submitting')} />
        </form>
      </Form>
    </AccountSection>
  );
}
