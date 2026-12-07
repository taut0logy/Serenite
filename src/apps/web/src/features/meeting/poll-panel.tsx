'use client';

import { useState } from 'react';
import type { PollView } from '@serenite/contracts';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { liveProblemKey } from './live-problem';

export function PollPanel({
  poll,
  facilitator,
  onVote,
  onClose,
}: {
  poll: PollView;
  facilitator: boolean;
  onVote: (pollId: string, option: number) => Promise<unknown>;
  onClose: (pollId: string) => Promise<unknown>;
}) {
  const t = useTranslations('meeting.inroom.poll');
  const tm = useTranslations('meeting.inroom');
  const [problem, setProblem] = useState<ReturnType<typeof liveProblemKey> | null>(null);
  const run = (job: () => Promise<unknown>) => {
    setProblem(null);
    job().catch((error) => setProblem(liveProblemKey(error)));
  };

  return (
    <Card className="min-w-0">
      <CardHeader className="gap-1">
        <CardTitle className="text-base [overflow-wrap:anywhere]">{poll.question}</CardTitle>
        <p className="text-sm text-muted-foreground">{poll.closed ? t('closed') : t('open')}</p>
      </CardHeader>
      <CardContent className="grid gap-2">
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {tm(problem)}
          </p>
        )}
        <ul className="grid gap-2">
          {poll.options.map((option, index) => (
            <li key={index} className="min-w-0">
              <Button
                variant={poll.mine === index ? 'default' : 'outline'}
                className="h-auto min-h-touch w-full justify-between gap-3 whitespace-normal"
                aria-pressed={poll.mine === index}
                disabled={poll.closed}
                onClick={() => run(() => onVote(poll.id, index))}
              >
                <span className="min-w-0 text-start [overflow-wrap:anywhere]">{option}</span>
                {poll.counts && (
                  <span
                    className="shrink-0"
                    aria-label={t('votes', { count: poll.counts[index] ?? 0 })}
                  >
                    {poll.counts[index] ?? 0}
                  </span>
                )}
              </Button>
            </li>
          ))}
        </ul>
        {facilitator && !poll.closed && (
          <Button variant="outline" onClick={() => run(() => onClose(poll.id))}>
            {t('close')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
