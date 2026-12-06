import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

export function getStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem('ledger-theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: ThemeMode) {
  document.documentElement.dataset.theme = theme;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    localStorage.setItem('ledger-theme', theme);
  } catch {
    // Ignore storage errors
  }
}

export function ThemeToggle({ compact = false, plain = false }: { compact?: boolean; plain?: boolean }) {
  const [theme, setTheme] = useState<ThemeMode>(getStoredTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const next = theme === 'light' ? 'dark' : 'light';

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      className={
        plain
          ? 'inline-flex items-center justify-center w-11 h-11 rounded-full text-[var(--cx-muted)] hover:text-[var(--cx-text)] transition-colors cursor-pointer bg-transparent border-0 p-0'
          : 'inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      }
    >
      {theme === 'light' ? <Moon className="w-3.5 h-3.5" strokeWidth={1.6} /> : <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />}
      {!compact && !plain && <span>{theme === 'light' ? 'Dark' : 'Light'}</span>}
    </button>
  );
}
