'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { ContactForm } from './contact-form';
import { ContactList } from './contact-list';
import { useContacts } from './use-contacts';
import { SupportDisclosure } from '@/features/crisis/support-disclosure';

const MAX_CONTACTS = 3;

export function ContactsPage() {
  const t = useTranslations('companionContacts');
  const c = useTranslations('companion');
  const { contacts, failed, load } = useContacts();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-2">
        <h1 className="page-title">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
        <p className="text-muted-foreground">{t('storage')}</p>
      </div>
      {failed ? (
        <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />
      ) : contacts ? (
        <>
          <section className="grid gap-3" aria-labelledby="contacts-list">
            <h2 id="contacts-list" className="section-title">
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
      <SupportDisclosure label={c('safety.always')} />
    </PageContainer>
  );
}
