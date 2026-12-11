import type * as React from 'react';
import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-28 w-full rounded-lg border-2 border-input bg-card px-3.5 py-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground hover:shadow-[3px_3px_0_var(--accent)] disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:border-ring focus-visible:focus-ring',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
