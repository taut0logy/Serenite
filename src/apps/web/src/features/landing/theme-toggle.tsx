'use client';

import { MoonIcon, SunIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { THEME_KEY } from '@/components/theme/theme-script';

export function ThemeToggle({ toDark, toLight }: { toDark: string; toLight: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === 'dark'), []);
  const flip = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    setDark(!dark);
  };
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <button
      type="button"
      aria-label={dark ? toLight : toDark}
      onClick={flip}
      className="grid size-touch place-items-center rounded-lg border-2 border-transparent transition-colors outline-none hover:border-foreground hover:bg-accent hover:text-accent-foreground focus-visible:focus-ring"
    >
      <Icon aria-hidden className="size-5" />
    </button>
  );
}
