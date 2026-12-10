'use client';

import { useRef } from 'react';
import { ApiProblem } from '@/features/vault/api-problem';
import { StepUpRequired } from './step-up';

export function useIdempotencyKey() {
  const keys = useRef(new Map<string, string>());
  return async <T>(kind: string, run: (key: string) => Promise<T>) => {
    const key = keys.current.get(kind) ?? crypto.randomUUID();
    keys.current.set(kind, key);
    try {
      const result = await run(key);
      keys.current.delete(kind);
      return result;
    } catch (error) {
      if (error instanceof ApiProblem || error instanceof StepUpRequired) keys.current.delete(kind);
      throw error;
    }
  };
}
