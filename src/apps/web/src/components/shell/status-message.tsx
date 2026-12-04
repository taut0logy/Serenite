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
    <PageContainer className="grid justify-items-start gap-4 py-10 sm:py-16">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-prose text-muted-foreground">{description}</p>
      {action}
    </PageContainer>
  );
}
