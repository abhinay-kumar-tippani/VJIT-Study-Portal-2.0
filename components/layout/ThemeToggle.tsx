'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div
        className={compact ? 'w-[44px] h-[44px] rounded-study' : 'w-full h-[44px] rounded-study'}
        aria-hidden="true"
      />
    );
  }

  const isDark = resolvedTheme === 'dark';
  const nextLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
        aria-label={nextLabel}
        title={nextLabel}
        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study border border-border bg-surface text-secondary hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer"
      >
        {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={nextLabel}
      aria-pressed={isDark}
      className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-study text-sm font-medium text-secondary hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer border border-transparent hover:border-border"
    >
      {isDark ? (
        <Moon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
      ) : (
        <Sun className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
      )}
      <span>{isDark ? 'Dark theme' : 'Light theme'}</span>
      <span
        aria-hidden="true"
        className={`ml-auto w-10 h-5 rounded-full relative flex-shrink-0 transition-colors border ${
          isDark
            ? 'bg-accent border-accent'
            : 'bg-surface-hover border-control-border/60'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full transition-transform ${
            isDark
              ? 'translate-x-5 bg-on-accent'
              : 'translate-x-0 bg-secondary'
          }`}
        />
      </span>
    </button>
  );
}
