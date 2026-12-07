'use client';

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

export function LeaveDialog({
  open,
  onOpenChange,
  facilitator,
  pending,
  onLeave,
  onEnd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facilitator: boolean;
  pending: boolean;
  onLeave: () => void;
  onEnd: () => void;
}) {
  const t = useTranslations('meeting.leave');
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{facilitator ? t('facilitatorBody') : t('body')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            size="lg"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            {t('stay')}
          </Button>
          <Button size="lg" disabled={pending} onClick={onLeave}>
            {t('confirm')}
          </Button>
          {facilitator && (
            <Button variant="destructive" size="lg" disabled={pending} onClick={onEnd}>
              {t('endForAll')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
