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

const PHOTO = '/assets/img/photo-f64807339';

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
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  return (
    <PageContainer className="grid flex-1 items-center gap-12 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_28rem]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${PHOTO}-960.jpg`}
        srcSet={`${PHOTO}-500.jpg 500w, ${PHOTO}-960.jpg 960w, ${PHOTO}.jpg 1280w`}
        sizes="(max-width: 1023px) 0px, 50vw"
        alt=""
        className="hidden h-full max-h-[44rem] min-h-[30rem] w-full rounded-3xl object-cover lg:block"
      />
      <Card className="w-full max-w-md justify-self-center lg:max-w-none">
        <CardHeader>
          <CardTitle
            asChild
            className="font-display text-3xl leading-tight font-medium outline-none"
          >
            <h1 ref={heading} tabIndex={-1}>
              {title}
            </h1>
          </CardTitle>
          {description && <CardDescription className="text-base">{description}</CardDescription>}
        </CardHeader>
        {children && <CardContent className="grid gap-4">{children}</CardContent>}
        {footer && (
          <CardFooter className="flex-wrap justify-center gap-x-2 text-sm">{footer}</CardFooter>
        )}
      </Card>
    </PageContainer>
  );
}
