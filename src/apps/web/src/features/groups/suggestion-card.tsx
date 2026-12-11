'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { AcceptDialog } from './accept-dialog';
import { ActionDialog } from './action-dialog';
import { BandRange } from './band-range';
import { domainLabelKeys } from './domain-labels';
import { dismissSuggestion, type Suggestion } from './groups-api';
import { isSuggestionGone } from './problem-message';
import { ScheduleSummary } from './schedule-summary';

export function SuggestionCard({
  suggestion,
  onChanged,
}: {
  suggestion: Suggestion;
  onChanged: () => void;
}) {
  const t = useTranslations('groups.suggestion');
  const tg = useTranslations('groups');
  const [target, setTarget] = useState<Suggestion['alternatives'][number] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dismissFailed, setDismissFailed] = useState(false);

  const dismiss = async () => {
    setConfirming(false);
    setHidden(true);
    setDismissFailed(false);
    try {
      await dismissSuggestion(suggestion.id);
      onChanged();
    } catch (error) {
      redirectIfUnauthorized(error);
      if (isSuggestionGone(error)) {
        onChanged();
        return;
      }
      setHidden(false);
      setDismissFailed(true);
    }
  };

  if (hidden) return null;
  return (
    <section
      className="halftone grid gap-4 rounded-lg border-2 border-foreground bg-card p-5 shadow-[8px_8px_0_var(--color-teal)] sm:p-6"
      aria-labelledby="suggestion-title"
    >
      <h2 id="suggestion-title" className="section-title">
        {t('title')}
      </h2>
      <p>{t(`trigger.${suggestion.trigger}`, { name: suggestion.currentGroup.name })}</p>
      {dismissFailed && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t('dismissFailed')}</AlertDescription>
        </Alert>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {suggestion.alternatives.map(({ group, reasons }) => {
          const labels = domainLabelKeys(reasons);
          return (
            <li key={group.id} className="grid min-w-0">
              <Card>
                <CardHeader>
                  <CardTitle
                    asChild
                    className="font-display text-xl font-black [overflow-wrap:anywhere] [font-stretch:112%]"
                  >
                    <h3>{group.name}</h3>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  {labels.length > 0 && (
                    <p className="text-sm">
                      {tg('reasons', { list: labels.map((key) => tg(key)).join(', ') })}
                    </p>
                  )}
                  <BandRange group={group} />
                  <ScheduleSummary group={group} />
                  <Button
                    className="justify-self-start"
                    onClick={() => setTarget({ group, reasons })}
                  >
                    {t('accept')}
                  </Button>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
      <Button variant="outline" className="justify-self-start" onClick={() => setConfirming(true)}>
        {t('dismiss')}
      </Button>
      <ActionDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('dismissTitle')}
        description={t('dismissBody')}
        confirmLabel={t('dismissConfirm')}
        pending={false}
        onConfirm={() => void dismiss()}
      />
      {target && (
        <AcceptDialog
          suggestionId={suggestion.id}
          target={{ id: target.group.id, name: target.group.name }}
          currentName={suggestion.currentGroup.name}
          open
          onOpenChange={(open) => !open && setTarget(null)}
          onAccepted={() => {
            setTarget(null);
            onChanged();
          }}
          onGone={onChanged}
        />
      )}
    </section>
  );
}
