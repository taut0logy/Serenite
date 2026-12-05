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
import { CrisisResources } from './crisis-resources';

export function CrisisPanel({ open, onAcknowledge }: { open: boolean; onAcknowledge: () => void }) {
  const t = useTranslations('assessment.crisis');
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
        <CrisisResources />
        <DialogFooter>
          <Button size="lg" onClick={onAcknowledge}>
            {t('acknowledge')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
