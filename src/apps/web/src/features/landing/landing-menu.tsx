'use client';

import { MenuIcon } from 'lucide-react';
import { useRef } from 'react';
import type * as React from 'react';

export function LandingMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className="group relative xl:hidden">
      <summary
        aria-label={label}
        className="grid size-touch cursor-pointer list-none place-items-center rounded-lg border-2 border-foreground outline-none group-open:bg-sun group-open:text-ink focus-visible:focus-ring [&::-webkit-details-marker]:hidden"
      >
        <MenuIcon aria-hidden className="size-5" />
      </summary>
      <div
        onClick={(e) => {
          if ((e.target as Element).closest('a') && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
