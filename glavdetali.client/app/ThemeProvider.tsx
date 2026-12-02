"use client";

import * as React from "react";

export type TuiTheme = "dark" | "light";

const STORAGE_KEY = "tui-theme";

type ThemeContextValue = {
  theme: TuiTheme;
  setTheme: (theme: TuiTheme) => void;
  toggleTheme: () => void;
};

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function applyThemeToDom(theme: TuiTheme) {
  document.documentElement.setAttribute("tuitheme", theme);
}

function detectInitialTheme(): TuiTheme {
  if (typeof window === "undefined") return "dark";

  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;

  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;

  return prefersDark ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<TuiTheme>("dark");

  React.useEffect(() => {
    const initial = detectInitialTheme();
    setThemeState(initial);
    applyThemeToDom(initial);
  }, []);

  const setTheme = React.useCallback((next: TuiTheme) => {
    setThemeState(next);
    applyThemeToDom(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}

