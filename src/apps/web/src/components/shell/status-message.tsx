import type * as React from 'react';
import { PageContainer } from './page-container';

export function StatusMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <PageContainer className="grid justify-items-start py-10 sm:py-16">
      <section className="halftone grid w-full max-w-2xl justify-items-start gap-4 rounded-lg border-2 border-foreground bg-card p-6 shadow-[8px_8px_0_var(--color-pink)] sm:p-10">
        <h1 className="page-title">{title}</h1>
        <p className="max-w-prose text-muted-foreground">{description}</p>
        {action}
      </section>
    </PageContainer>
  );
}
