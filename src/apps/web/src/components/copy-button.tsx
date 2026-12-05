'use client';

import { CopyIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

export function CopyButton({
  text,
  label,
  copied,
  failed,
}: {
  text: string;
  label: string;
  copied: string;
  failed: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className="justify-self-start"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => toast.success(copied),
          () => toast.error(failed),
        )
      }
    >
      <CopyIcon aria-hidden />
      {label}
    </Button>
  );
}
