'use client';

import type * as React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';

export function TextareaField({
  name,
  label,
  ...area
}: { name: string; label: string } & Omit<React.ComponentProps<typeof Textarea>, 'name'>) {
  const { control } = useFormContext();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Textarea {...area} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
