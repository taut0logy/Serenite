'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { PageContainer } from '@/components/shell/page-container';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function AuthCard({
  title,
  description,
  footer,
  focusTitle = false,
  children,
}: {
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  focusTitle?: boolean;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  return (
    <PageContainer className="flex flex-1 items-center justify-center py-8 sm:py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle
            ref={heading}
            role="heading"
            aria-level={1}
            tabIndex={-1}
            className="text-2xl tracking-tight outline-none"
          >
            {title}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        {children && <CardContent className="grid gap-4">{children}</CardContent>}
        {footer && (
          <CardFooter className="flex-wrap justify-center gap-x-2 text-sm">{footer}</CardFooter>
        )}
      </Card>
    </PageContainer>
  );
}
