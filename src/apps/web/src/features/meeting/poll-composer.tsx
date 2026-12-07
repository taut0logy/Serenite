'use client';

import { useState } from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { liveProblemKey } from './live-problem';

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 5;

export function PollComposer({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (question: string, options: string[]) => Promise<unknown>;
}) {
  const t = useTranslations('meeting.inroom.poll');
  const tm = useTranslations('meeting.inroom');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [problem, setProblem] = useState<ReturnType<typeof liveProblemKey> | null>(null);
  const [pending, setPending] = useState(false);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const valid = question.trim() !== '' && filled.length >= MIN_OPTIONS;

  const submit = async () => {
    setPending(true);
    setProblem(null);
    try {
      await onCreate(question, filled);
      setQuestion('');
      setOptions(['', '']);
      onOpenChange(false);
    } catch (error) {
      setProblem(liveProblemKey(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('createTitle')}</DialogTitle>
          <DialogDescription>{t('createBody')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !pending) void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="poll-question">{t('question')}</Label>
            <Input
              id="poll-question"
              maxLength={200}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>
          <ul className="grid gap-2">
            {options.map((value, index) => (
              <li key={index} className="flex items-end gap-2">
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <Label htmlFor={`poll-option-${index}`}>
                    {t('option', { number: index + 1 })}
                  </Label>
                  <Input
                    id={`poll-option-${index}`}
                    maxLength={80}
                    value={value}
                    onChange={(e) =>
                      setOptions((all) => all.map((o, i) => (i === index ? e.target.value : o)))
                    }
                  />
                </div>
                {options.length > MIN_OPTIONS && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('removeOption', { number: index + 1 })}
                    onClick={() => setOptions((all) => all.filter((_, i) => i !== index))}
                  >
                    <XIcon aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {options.length < MAX_OPTIONS && (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => setOptions((all) => [...all, ''])}
            >
              <PlusIcon aria-hidden />
              {t('addOption')}
            </Button>
          )}
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {tm(problem)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" size="lg" disabled={!valid || pending}>
              {t('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
