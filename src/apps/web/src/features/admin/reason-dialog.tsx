'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Textarea } from '@/components/ui/textarea';
import { reasonIssue, typedMatches } from './reason';

export function ReasonDialog({
  open,
  onOpenChange,
  title,
  confirmLabel,
  destructive,
  typed,
  children,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  confirmLabel: string;
  destructive?: boolean;
  typed?: string;
  children?: ReactNode;
  onConfirm: (reason: string) => Promise<string | null>;
}) {
  const t = useTranslations('admin.reason');
  const [reason, setReason] = useState('');
  const [typedValue, setTypedValue] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issue = reasonIssue(reason);
  const ready = !issue && (typed === undefined || typedMatches(typedValue, typed));

  const close = (next: boolean) => {
    if (pending) return;
    if (!next) {
      setReason('');
      setTypedValue('');
      setError(null);
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    if (!ready) return;
    setPending(true);
    setError(null);
    const failure = await onConfirm(reason.trim());
    setPending(false);
    if (failure) setError(failure);
    else close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="grid gap-2">{children}</div>
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="admin-reason">{t('label')}</Label>
          <Textarea
            id="admin-reason"
            value={reason}
            aria-invalid={issue === 'tooLong'}
            aria-describedby="admin-reason-hint"
            onChange={(event) => setReason(event.target.value)}
          />
          <p
            id="admin-reason-hint"
            className={
              issue === 'tooLong' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
            }
          >
            {issue === 'tooLong' ? t('tooLong') : t('hint')}
          </p>
        </div>
        {typed !== undefined && (
          <div className="grid gap-2">
            <Label htmlFor="admin-typed" className="break-all">
              {t('typed', { value: typed })}
            </Label>
            <Input
              id="admin-typed"
              value={typedValue}
              autoComplete="off"
              onChange={(event) => setTypedValue(event.target.value)}
            />
          </div>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => close(false)}>
            {t('back')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending || !ready}
            onClick={() => void confirm()}
          >
            {pending && <Loader2Icon className="animate-spin" aria-hidden />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
