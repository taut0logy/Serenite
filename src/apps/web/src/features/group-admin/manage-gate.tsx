'use client';

import type { ReactNode } from 'react';
import { LoadingStatus } from '@/components/loading-status';
import { NotAvailable } from './not-available';
import { useStaffRoles } from './use-staff-roles';

export function ManageGate({ adminOnly, children }: { adminOnly?: boolean; children: ReactNode }) {
  const { pending, isAdmin, isStaff } = useStaffRoles();
  if (pending) return <LoadingStatus />;
  return (adminOnly ? isAdmin : isStaff) ? children : <NotAvailable />;
}
