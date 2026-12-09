'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { Link } from '@/i18n/navigation';
import { ContactForm } from './contact-form';
import { ContactList } from './contact-list';
import { useContacts } from './use-contacts';

const MAX_CONTACTS = 3;

export function ContactsPage() {
  const t = useTranslations('companionContacts');
  const c = useTranslations('companion');
  const { contacts, failed, load } = useContacts();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
        <p className="text-muted-foreground">{t('storage')}</p>
      </div>
      {failed ? (
        <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />
      ) : contacts ? (
        <>
          <section className="grid gap-3" aria-labelledby="contacts-list">
            <h2 id="contacts-list" className="text-lg font-semibold">
              {t('listTitle')}
            </h2>
            <ContactList contacts={contacts} onChanged={() => void load()} />
          </section>
          {contacts.length < MAX_CONTACTS && <ContactForm onAdded={() => void load()} />}
        </>
      ) : (
        <LoadingStatus />
      )}
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/companion">{t('back')}</Link>
      </Button>
      <details className="rounded-md border p-3">
        <summary className="min-h-touch cursor-pointer py-2 font-medium">
          {c('safety.always')}
        </summary>
        <div className="pt-2">
          <CrisisResources />
        </div>
      </details>
    </PageContainer>
  );
}
