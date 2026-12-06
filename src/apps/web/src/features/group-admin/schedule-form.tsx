'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { AccountSection } from '@/features/account/account-section';
import { FormError } from '@/features/auth/form-error';
import { TextField } from '@/features/auth/text-field';
import { attempt, saveSchedule, type Group, type Schedule } from './admin-api';
import { ScopeDialog } from './scope-dialog';
import { scheduleFormSchema, type ScheduleFormInput, type ScheduleFormOutput } from './schemas';
import { SelectField } from './select-field';
import { zonedFields } from './zoned-time';
import { problemCode, useGroupProblem } from './use-group-problem';

const ZONE = 'Asia/Dhaka';
const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'] as const;
const CADENCES = ['weekly', 'biweekly', 'monthly'] as const;

const defaultsOf = (schedule: Group['schedule']): ScheduleFormInput => ({
  cadence: schedule?.cadence ?? 'weekly',
  weekday: schedule?.weekday === undefined ? '' : String(schedule.weekday),
  dayOfMonth: schedule?.dayOfMonth === undefined ? '' : String(schedule.dayOfMonth),
  time: schedule?.time ?? '18:00',
  durationMinutes: String(schedule?.durationMinutes ?? 60),
  timezone: schedule?.timezone ?? ZONE,
  anchorDate: schedule?.anchorDate ?? zonedFields(new Date(), schedule?.timezone ?? ZONE).date,
});

export function ScheduleForm({
  group,
  from,
  onSaved,
  onConflict,
  onPast,
  onWhole,
}: {
  group: Group;
  from: { id: string; startsAt: string } | null;
  onSaved: (group: Group) => void;
  onConflict: () => void;
  onPast: () => void;
  onWhole: () => void;
}) {
  const t = useTranslations('groupAdmin.schedule');
  const validation = useTranslations('groupAdmin.validation');
  const weekdays = useTranslations('groupAdmin.weekdays');
  const cadences = useTranslations('groupAdmin.cadences');
  const problem = useGroupProblem();
  const format = useFormatter();
  const [pending, setPending] = useState<{ schedule: Schedule | null } | null>(null);
  const form = useForm<ScheduleFormInput, unknown, ScheduleFormOutput>({
    resolver: zodResolver(scheduleFormSchema(validation)),
    defaultValues: defaultsOf(group.schedule),
  });
  const [cadence, timezone] = useWatch({ control: form.control, name: ['cadence', 'timezone'] });

  const confirm = async (): Promise<string | null> => {
    const result = await attempt(() =>
      saveSchedule(group.id, pending!.schedule, from?.id ?? 'now'),
    );
    if ('data' in result) {
      toast.success(t('saved'));
      form.reset(defaultsOf(result.data.schedule));
      onSaved(result.data);
      return null;
    }
    const code = problemCode(result.error);
    if (code === 'group.version_conflict') {
      onConflict();
      return null;
    }
    if (code === 'occurrence.past') onPast();
    return problem(result.error);
  };

  return (
    <AccountSection
      title={t('title')}
      description={
        from
          ? t('fromDescription', {
              when: format.dateTime(new Date(from.startsAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: group.schedule?.timezone ?? ZONE,
              }),
            })
          : t('description')
      }
    >
      {from && (
        <Button variant="outline" className="justify-self-start" onClick={onWhole}>
          {t('whole')}
        </Button>
      )}
      <Form {...(form as unknown as UseFormReturn<ScheduleFormInput>)}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit((v) => setPending({ schedule: v }))(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <SelectField
            name="cadence"
            label={t('cadence')}
            options={CADENCES.map((c) => ({ value: c, label: cadences(c) }))}
          />
          {cadence === 'monthly' ? (
            <TextField name="dayOfMonth" label={t('dayOfMonth')} type="number" min={1} max={31} />
          ) : (
            <SelectField
              name="weekday"
              label={t('weekday')}
              options={[
                { value: '', label: t('chooseDay') },
                ...WEEKDAYS.map((d) => ({ value: d, label: weekdays(d) })),
              ]}
            />
          )}
          <TextField name="time" label={t('time', { timezone })} type="time" />
          <TextField
            name="durationMinutes"
            label={t('duration')}
            type="number"
            min={30}
            max={180}
          />
          <TextField
            name="timezone"
            label={t('timezone')}
            autoComplete="off"
            autoCapitalize="none"
          />
          <p className="-mt-2 text-sm text-muted-foreground">{t('timezoneHint')}</p>
          <TextField name="anchorDate" label={t('anchor')} type="date" />
          <p className="-mt-2 text-sm text-muted-foreground">{t('anchorHint')}</p>
          <Button type="submit">{t('save')}</Button>
        </form>
      </Form>
      {group.schedule && (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => setPending({ schedule: null })}
        >
          {t('end')}
        </Button>
      )}
      <ScopeDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        scope={from ? 'following' : 'all'}
        ending={pending?.schedule === null}
        onConfirm={confirm}
      />
    </AccountSection>
  );
}
