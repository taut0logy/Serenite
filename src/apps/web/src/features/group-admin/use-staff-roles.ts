'use client';

import { authClient } from '@/features/auth/auth-client';

export function useStaffRoles() {
  const { data, isPending } = authClient.useSession();
  const roles = String((data?.user as { role?: string | null } | undefined)?.role ?? '').split(',');
  const isAdmin = roles.includes('admin');
  return { pending: isPending, isAdmin, isStaff: isAdmin || roles.includes('facilitator') };
}
