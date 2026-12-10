'use client';

import { useRef } from 'react';
import { ApiProblem } from '@/features/vault/api-problem';
import { StepUpRequired } from './step-up';

export function useIdempotencyKey() {
  const key = useRef(crypto.randomUUID());
  return async <T>(run: (key: string) => Promise<T>) => {
    try {
      const result = await run(key.current);
      key.current = crypto.randomUUID();
      return result;
    } catch (error) {
      if (error instanceof ApiProblem || error instanceof StepUpRequired)
        key.current = crypto.randomUUID();
      throw error;
    }
  };
}
