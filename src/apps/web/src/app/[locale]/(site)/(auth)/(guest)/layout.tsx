import type { ReactNode } from 'react';
import { GuestOnly } from '@/features/auth/guest-only';

export default function GuestLayout({ children }: { children: ReactNode }) {
  return <GuestOnly>{children}</GuestOnly>;
}
