import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

/** The saved choice if there is one, otherwise whatever the computer is set to. */
export function pickTheme(saved: string | null, systemPrefersDark: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved;
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * The current theme, kept outside React so the header button and the toasts read the
 * same value. Dark mode is the class "dark" on <html>; index.css holds both palettes.
 * (index.html sets the class once before React loads, to avoid a flash of the wrong one.)
 */
let theme: Theme = pickTheme(
  localStorage.getItem(STORAGE_KEY),
  window.matchMedia('(prefers-color-scheme: dark)').matches,
);
const listeners = new Set<() => void>();

function apply() {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
apply();

export function setTheme(next: Theme) {
  theme = next;
  localStorage.setItem(STORAGE_KEY, next);
  apply();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: re-renders the component whenever the theme changes. */
export const useTheme = () => useSyncExternalStore(subscribe, () => theme);
