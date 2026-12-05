'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const POINTS = ['noAccountId', 'plain', 'match', 'logs', 'withdraw', 'keep', 'confirm'] as const;

export function ConsentDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('results.consent');
  const [read, setRead] = useState(false);
  const id = useId();
  const close = () => {
    setRead(false);
    onCancel();
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('dialogTitle')}</DialogTitle>
          <DialogDescription>{t('intro')}</DialogDescription>
        </DialogHeader>
        <ul className="grid list-disc gap-2 pl-5 text-sm">
          {POINTS.map((point) => (
            <li key={point}>{t(`points.${point}`)}</li>
          ))}
        </ul>
        <div className="flex min-h-touch items-center gap-3">
          <Checkbox id={id} checked={read} onCheckedChange={(v) => setRead(v === true)} />
          <label htmlFor={id} className="flex-1 py-2 text-sm">
            {t('understand')}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={close}>
            {t('cancel')}
          </Button>
          <Button
            size="lg"
            disabled={!read}
            onClick={() => {
              setRead(false);
              onConfirm();
            }}
          >
            {t('turnOn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
