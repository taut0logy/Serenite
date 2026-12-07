'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { AccountSection } from '@/features/account/account-section';
import { Button } from '@/components/ui/button';
import { CategoryRow } from './category-row';
import { CATEGORIES } from './preferences-form-state';
import { QuietHoursFields } from './quiet-hours-fields';
import { usePreferencesForm } from './use-preferences-form';

export function PreferencesForm() {
  const t = useTranslations('notifications.settings');
  const f = usePreferencesForm();

  if (f.status === 'loading') return <LoadingStatus />;
  if (f.status === 'failed' || !f.form)
    return <LoadFailed message={t('loadFailed')} onRetry={() => void f.load()} />;
  const form = f.form;
  return (
    <form
      className="grid gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void f.save();
      }}
    >
      <AccountSection title={t('categoriesTitle')} description={t('categoriesDescription')}>
        {CATEGORIES.filter((c) => c !== 'staff' || f.staff).map((c) => (
          <CategoryRow
            key={c}
            category={c}
            value={form.categories[c]}
            onChange={(next) =>
              f.change({ ...form, categories: { ...form.categories, [c]: next } })
            }
          />
        ))}
      </AccountSection>
      <AccountSection title={t('quiet.title')} description={t('quiet.description')}>
        <QuietHoursFields
          value={form.quiet}
          timeZone={f.timeZone}
          onChange={(quiet) => f.change({ ...form, quiet })}
        />
      </AccountSection>
      <div className="grid gap-3">
        {f.outcome !== 'idle' && (
          <p role={f.outcome === 'saved' ? 'status' : 'alert'}>{t(`outcome.${f.outcome}`)}</p>
        )}
        <Button type="submit" size="lg" className="justify-self-start" disabled={f.busy}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
}
