import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const THEME_STORAGE_KEY = 'sangshecan_theme_mode';

export interface TenantThemeContextValue {
  isDark: boolean;
  isPrecisionTheme: boolean;
  toggleDarkMode: () => void;
  setDarkMode: (dark: boolean) => void;
}

const TenantThemeContext = createContext<TenantThemeContextValue | null>(null);

export function TenantThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-tenant-color-scheme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const value = useMemo<TenantThemeContextValue>(
    () => ({
      isDark,
      isPrecisionTheme: true,
      toggleDarkMode: () => setIsDark((prev) => !prev),
      setDarkMode: (dark: boolean) => setIsDark(dark),
    }),
    [isDark],
  );

  return <TenantThemeContext.Provider value={value}>{children}</TenantThemeContext.Provider>;
}

export function useTenantPageTheme(): TenantThemeContextValue {
  const ctx = useContext(TenantThemeContext);
  if (!ctx) {
    return {
      isDark: false,
      isPrecisionTheme: true,
      toggleDarkMode: () => {},
      setDarkMode: () => {},
    };
  }
  return ctx;
}

export function useOptionalTenantTheme(): TenantThemeContextValue | null {
  return useContext(TenantThemeContext);
}
