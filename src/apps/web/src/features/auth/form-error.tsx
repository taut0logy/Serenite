'use client';

import { CircleAlertIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function FormError({ children }: { children?: ReactNode }) {
  const root = useFormContext().formState.errors.root;
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (root) alert.current?.focus();
  }, [root]);
  if (!root) return null;
  return (
    <Alert ref={alert} variant="destructive" tabIndex={-1} className="outline-none">
      <CircleAlertIcon aria-hidden />
      <AlertDescription>
        <p>{root.message}</p>
        {children}
      </AlertDescription>
    </Alert>
  );
}
