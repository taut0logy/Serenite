'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

const SETTLE_MS = 250;

// Disabled briefly after mount so a double tap cannot answer the next question too.
export function OptionList({
  labelledBy,
  options,
  onPick,
}: {
  labelledBy: string;
  options: readonly { value: number; label: string }[];
  onPick: (value: number) => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid gap-2">
      {options.map((o) => (
        <Button
          key={o.value}
          variant="outline"
          size="lg"
          disabled={!ready}
          className="h-auto min-h-14 w-full justify-start rounded-xl py-3 text-left text-base whitespace-normal hover:border-primary hover:bg-secondary/60 disabled:opacity-100"
          onClick={() => onPick(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
