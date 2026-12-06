'use client';

import { Loader2Icon } from 'lucide-react';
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

export function VersionConflictDialog({
  open,
  pending,
  onReload,
}: {
  open: boolean;
  pending: boolean;
  onReload: () => void;
}) {
  const t = useTranslations('groupAdmin.conflict');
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
          <Button size="lg" disabled={pending} onClick={onReload}>
            {pending && <Loader2Icon className="animate-spin" aria-hidden />}
            {t('reload')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
