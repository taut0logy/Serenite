'use client';

import { useEffect, useState } from 'react';
import { loadCrisisEntries, packageEntries } from './crisis-source';

export function useCrisisEntries() {
  const [entries, setEntries] = useState(packageEntries);
  useEffect(() => {
    let live = true;
    void loadCrisisEntries().then((loaded) => live && setEntries(loaded));
    return () => {
      live = false;
    };
  }, []);
  return entries;
}
