import { ChevronDownIcon, HeartHandshakeIcon } from 'lucide-react';
import { CrisisResources } from '@/features/assessment/crisis-resources';

export function SupportDisclosure({ label }: { label: string }) {
  return (
    <details className="group rounded-lg border-2 border-foreground bg-card">
      <summary className="flex min-h-touch cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 font-semibold outline-none focus-visible:focus-ring [&::-webkit-details-marker]:hidden">
        <HeartHandshakeIcon aria-hidden className="size-5 shrink-0 text-destructive" />
        <span className="flex-1">{label}</span>
        <ChevronDownIcon
          aria-hidden
          className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="border-t-2 border-border p-4">
        <CrisisResources />
      </div>
    </details>
  );
}
