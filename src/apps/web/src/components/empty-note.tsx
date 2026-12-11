import type * as React from 'react';
import { cn } from '@/lib/utils';

export function EmptyNote({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        'halftone rounded-lg border-2 border-dashed border-foreground/30 px-5 py-8 text-center text-muted-foreground',
        className,
      )}
    >
      {children}
    </p>
  );
}
