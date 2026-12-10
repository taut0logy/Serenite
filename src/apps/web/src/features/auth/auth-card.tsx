'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Link } from '@/i18n/navigation';

const PHOTO = '/assets/img/photo-f195751909';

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
  const credits = useTranslations('shell');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  return (
    <PageContainer className="grid flex-1 items-center gap-12 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_28rem]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${PHOTO}-960.jpg`}
        srcSet={`${PHOTO}-500.jpg 500w, ${PHOTO}-960.jpg 960w, ${PHOTO}-1280.jpg 1280w`}
        sizes="(max-width: 1023px) 0px, 50vw"
        alt=""
        className="hidden h-full max-h-[44rem] min-h-[30rem] w-full rounded-3xl object-cover lg:block"
      />
      <div className="grid w-full max-w-md justify-self-center gap-3 lg:max-w-none">
        <Card>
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
        <Link
          href="/credits"
          className="hidden min-h-touch items-center justify-self-center text-sm text-muted-foreground underline-offset-4 hover:underline lg:inline-flex"
        >
          {credits('credits')}
        </Link>
      </div>
    </PageContainer>
  );
}
