import type * as React from 'react';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function AuthLink(props: React.ComponentProps<typeof Link>) {
  return (
    <Button asChild variant="link">
      <Link {...props} />
    </Button>
  );
}
