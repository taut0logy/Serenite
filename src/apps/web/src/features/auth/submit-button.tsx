'use client';

import { Loader2Icon } from 'lucide-react';
import { useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';

export function SubmitButton({
  label,
  pendingLabel,
  variant,
}: {
  label: string;
  pendingLabel: string;
  variant?: 'destructive' | undefined;
}) {
  const { isSubmitting, isSubmitSuccessful } = useFormContext().formState;
  return (
    <Button
      type="submit"
      variant={variant}
      disabled={isSubmitting || isSubmitSuccessful}
      className="w-full"
    >
      {isSubmitting && <Loader2Icon className="animate-spin" aria-hidden />}
      {isSubmitting ? pendingLabel : label}
    </Button>
  );
}
