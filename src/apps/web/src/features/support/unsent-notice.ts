'use client';

import { useEffect, useState } from 'react';

const KEY = 'support.unsent';

export const markUnsent = () => sessionStorage.setItem(KEY, '1');

// A message is never stored; after a sign-in detour the page says it was lost.
export function useUnsentNotice(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem(KEY)) {
      sessionStorage.removeItem(KEY);
      setShown(true);
    }
  }, []);
  return shown;
}
