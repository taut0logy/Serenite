'use client';

import { useEffect } from 'react';

// The kit rewrites parts of the DOM, so it starts only after React has hydrated.
export function KitLoader() {
  useEffect(() => {
    for (const src of ['/assets/system.js', '/assets/layout/layout.js']) {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = src;
      document.body.append(script);
    }
  }, []);
  return null;
}
