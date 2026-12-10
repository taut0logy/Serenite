'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { BANDS } from '@serenite/assessment-banks';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { ApiProblem } from '@/features/vault/api-problem';
import { useRouter } from '@/i18n/navigation';
import { attempt, createGroup, updateGroup, type Group } from './admin-api';
import { groupFormSchema, type GroupFormInput, type GroupFormOutput } from './schemas';
import { SeedFields } from './seed-fields';
import { SelectField } from './select-field';
import { TextareaField } from './textarea-field';
import { problemCode, useGroupProblem } from './use-group-problem';

const ZERO_SEED = {
  depression: '0',
  anxiety: '0',
  trauma: '0',
  sleep: '0',
  social: '0',
  selfWorth: '0',
};

const defaultsOf = (group?: Group): GroupFormInput =>
  group
    ? {
        name: group.name,
        description: group.description,
        tags: group.tags.join(', '),
        minBand: group.minBand,
        maxBand: group.maxBand,
        capacity: String(group.capacity),
      }
    : {
        name: '',
        description: '',
        tags: '',
        minBand: 'MINIMAL',
        maxBand: 'MILD',
        capacity: '12',
        seed: ZERO_SEED,
      };

export function GroupForm({
  group,
  onSaved,
  onConflict,
}: {
  group?: Group;
  onSaved?: (group: Group) => void;
  onConflict?: () => void;
}) {
  const t = useTranslations('groupAdmin.form');
  const common = useTranslations('auth.common');
  const validation = useTranslations('groupAdmin.validation');
  const bands = useTranslations('groupAdmin.bands');
  const problem = useGroupProblem();
  const router = useRouter();
  const key = useRef(crypto.randomUUID());
  const form = useForm<GroupFormInput, unknown, GroupFormOutput>({
    resolver: zodResolver(groupFormSchema(validation)),
    defaultValues: defaultsOf(group),
  });
  useEffect(() => {
    if (group) form.reset(defaultsOf(group), { keepDirtyValues: true });
  }, [group, form]);
  const bandOptions = BANDS.map((b) => ({ value: b, label: bands(b) }));

  const onSubmit = async ({ seed, ...rest }: GroupFormOutput) => {
    const body = seed ? { ...rest, seed } : rest;
    const result = await attempt(() =>
      group
        ? updateGroup(key.current, group.id, group.version, body)
        : createGroup(key.current, { ...rest, seed: seed ?? {}, schedule: null }),
    );
    if ('data' in result) {
      if (!group) return router.push(`/groups/manage/${result.data.id}`);
      key.current = crypto.randomUUID();
      toast.success(t('saved'));
      form.reset(defaultsOf(result.data));
      return onSaved?.(result.data);
    }
    const { error } = result;
    if (error instanceof ApiProblem) key.current = crypto.randomUUID();
    const code = problemCode(error);
    if (code === 'group.version_conflict') return onConflict?.();
    if (code === 'group.capacity_below_members')
      return form.setError('capacity', { message: problem(error) });
    form.setError('root', { message: problem(error) });
  };

  return (
    <Form {...(form as unknown as UseFormReturn<GroupFormInput>)}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <FormError />
        <TextField name="name" label={t('name')} maxLength={80} />
        <TextareaField name="description" label={t('description')} maxLength={500} />
        <TextField name="tags" label={t('tags')} />
        <p className="-mt-2 text-sm text-muted-foreground">{t('tagsHint')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="minBand" label={t('minBand')} options={bandOptions} />
          <SelectField name="maxBand" label={t('maxBand')} options={bandOptions} />
        </div>
        <p className="-mt-2 text-sm text-muted-foreground">{t('bandHint')}</p>
        <TextField name="capacity" label={t('capacity')} type="number" min={3} max={12} />
        <SeedFields optional={Boolean(group)} />
        <SubmitButton label={group ? t('save') : t('create')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
