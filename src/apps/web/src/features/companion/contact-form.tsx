'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ExpiredNotice } from '../diary/expired-notice';
import { checkContact, type ContactFields } from './contact-draft';
import { contactsApi } from './contacts-api';
import { isExpired, useAssistantProblem } from './use-assistant-problem';

const BLANK: ContactFields = {
  name: '',
  senderName: '',
  phone: '',
  email: '',
  acknowledged: false,
};

export function ContactForm({ onAdded }: { onAdded: () => void }) {
  const t = useTranslations('companionContacts');
  const p = useTranslations('assistantProblems');
  const problem = useAssistantProblem();
  const [f, setF] = useState(BLANK);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const set = <K extends keyof ContactFields>(k: K, v: ContactFields[K]) => setF({ ...f, [k]: v });

  const submit = async () => {
    setFailure(null);
    setExpired(false);
    const checked = checkContact(f);
    if (!checked.ok) return setFailure(t(`form.issues.${checked.issue}`));
    setSending(true);
    try {
      await contactsApi.add(checked.body);
      setF(BLANK);
      toast.success(t('form.sent'));
      onAdded();
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else setFailure(problem(cause));
    }
    setSending(false);
  };

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-lg font-semibold">{t('form.title')}</h2>
      <div className="grid gap-2">
        <Label htmlFor="contact-name">{t('form.name')}</Label>
        <Input
          id="contact-name"
          value={f.name}
          maxLength={60}
          autoComplete="off"
          onChange={(e) => set('name', e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="contact-sender">{t('form.senderName')}</Label>
        <Input
          id="contact-sender"
          value={f.senderName}
          maxLength={60}
          autoComplete="off"
          aria-describedby="contact-sender-hint"
          onChange={(e) => set('senderName', e.target.value)}
        />
        <p id="contact-sender-hint" className="text-sm text-muted-foreground">
          {t('form.senderNameHint')}
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="contact-phone">{t('form.phone')}</Label>
        <Input
          id="contact-phone"
          type="tel"
          inputMode="tel"
          value={f.phone}
          autoComplete="off"
          aria-describedby="contact-phone-hint"
          onChange={(e) => set('phone', e.target.value)}
        />
        <p id="contact-phone-hint" className="text-sm text-muted-foreground">
          {t('form.phoneHint')}
        </p>
        {f.phone.trim() && !f.email.trim() && (
          <p className="text-sm text-muted-foreground">{t('smsNote')}</p>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="contact-email">{t('form.email')}</Label>
        <Input
          id="contact-email"
          type="email"
          value={f.email}
          autoComplete="off"
          onChange={(e) => set('email', e.target.value)}
        />
      </div>
      <div className="flex items-start gap-3">
        <Checkbox
          id="contact-ack"
          className="mt-1"
          checked={f.acknowledged}
          onCheckedChange={(on) => set('acknowledged', on === true)}
        />
        <Label htmlFor="contact-ack" className="font-normal leading-snug">
          {t('form.acknowledged')}
        </Label>
      </div>
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
      {failure && (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      )}
      <Button type="submit" size="lg" className="justify-self-start" disabled={sending}>
        {sending ? t('form.sending') : t('form.submit')}
      </Button>
    </form>
  );
}
