import type { ReactNode } from 'react';
import { PageContainer } from '@/components/shell/page-container';
import { AdminShell } from '@/features/admin/admin-shell';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <PageContainer className="grid max-w-6xl gap-6 py-8 sm:py-12">
      <AdminShell>{children}</AdminShell>
    </PageContainer>
  );
}
