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

export function ConflictDialog({ open, onReload }: { open: boolean; onReload: () => void }) {
  const t = useTranslations('assessment.conflict');
  const keep = (e: Event) => e.preventDefault();
  return (
    <Dialog open={open}>
      <DialogContent
        role="alertdialog"
        onEscapeKeyDown={keep}
        onPointerDownOutside={keep}
        onInteractOutside={keep}
      >
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button size="lg" onClick={onReload}>
            {t('reload')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
