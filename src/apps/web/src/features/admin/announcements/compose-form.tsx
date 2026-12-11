'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  AUDIENCES,
  BODY_MAX,
  CHANNELS,
  TITLE_MAX,
  draftIssues,
  type Audience,
  type Channel,
  type Draft,
} from './announcement-form';

export function ComposeForm({
  draft,
  pending,
  onChange,
  onReview,
}: {
  draft: Draft;
  pending: boolean;
  onChange: (next: Draft) => void;
  onReview: () => void;
}) {
  const t = useTranslations('admin.announcements.form');
  const issues = draftIssues(draft);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    onChange({ ...draft, [key]: value });
  const toggle = (channel: Channel, on: boolean) =>
    set(
      'channels',
      on ? [...draft.channels, channel] : draft.channels.filter((c) => c !== channel),
    );

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (issues.length === 0) onReview();
      }}
    >
      {(['En', 'Bn'] as const).map((lang) => (
        <fieldset
          key={lang}
          className="grid min-w-0 gap-3 rounded-lg border-2 border-border bg-card p-3"
        >
          <legend className="px-1 text-sm font-medium">{t(`lang.${lang}`)}</legend>
          <div className="grid gap-1.5">
            <Label htmlFor={`ann-title-${lang}`}>{t('title')}</Label>
            <Input
              id={`ann-title-${lang}`}
              value={draft[`title${lang}`]}
              maxLength={TITLE_MAX}
              onChange={(e) => set(`title${lang}`, e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`ann-body-${lang}`}>{t('body')}</Label>
            <Textarea
              id={`ann-body-${lang}`}
              value={draft[`body${lang}`]}
              maxLength={BODY_MAX}
              onChange={(e) => set(`body${lang}`, e.target.value)}
            />
          </div>
        </fieldset>
      ))}
      <div className="grid gap-1.5">
        <Label htmlFor="ann-audience">{t('audience')}</Label>
        <NativeSelect
          id="ann-audience"
          value={draft.audience}
          onChange={(e) => set('audience', e.target.value as Audience)}
        >
          {AUDIENCES.map((a) => (
            <option key={a} value={a}>
              {t(`audiences.${a}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t('channels')}</legend>
        {CHANNELS.map((c) => (
          <div key={c} className="flex items-center gap-2">
            <Checkbox
              id={`ann-channel-${c}`}
              checked={draft.channels.includes(c)}
              onCheckedChange={(on) => toggle(c, on === true)}
            />
            <Label htmlFor={`ann-channel-${c}`}>{t(`channelNames.${c}`)}</Label>
          </div>
        ))}
      </fieldset>
      <div className="grid gap-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id="ann-service"
            checked={draft.service}
            onCheckedChange={(on) => set('service', on === true)}
          />
          <Label htmlFor="ann-service">{t('service')}</Label>
        </div>
        <p className="text-sm text-muted-foreground">{t('serviceHint')}</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ann-send-at">{t('sendAt')}</Label>
        <Input
          id="ann-send-at"
          type="datetime-local"
          value={draft.sendAt}
          onChange={(e) => set('sendAt', e.target.value)}
        />
        <p className="text-sm text-muted-foreground">{t('sendAtHint')}</p>
      </div>
      <div className="grid justify-items-start gap-2">
        {issues.length > 0 && (
          <ul className="grid gap-1 text-sm text-muted-foreground">
            {issues.map((i) => (
              <li key={i}>{t(`issues.${i}`)}</li>
            ))}
          </ul>
        )}
        <Button type="submit" disabled={issues.length > 0 || pending}>
          {t('review')}
        </Button>
      </div>
    </form>
  );
}
