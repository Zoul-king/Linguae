"use client";

import * as React from "react";

type Theme = "light" | "dark";

const STORAGE_KEY = "linguae-theme";

/*
 * El tema vive en la clase `dark` del <html>. El script de <head> (layout)
 * la aplica antes de pintar, así no hay parpadeo. Este proveedor solo lee
 * esa clase y avisa a quien la use cuando cambia.
 */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function writeTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // localStorage puede estar bloqueado (modo privado); el tema se pierde al recargar.
  }
  listeners.forEach((notify) => notify());
}

const ThemeContext = React.createContext<{ theme: Theme; toggle: () => void }>({
  theme: "light",
  toggle: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = React.useSyncExternalStore(subscribe, readTheme, () => "light" as Theme);

  const toggle = React.useCallback(() => {
    writeTheme(readTheme() === "dark" ? "light" : "dark");
  }, []);

  const value = React.useMemo(() => ({ theme, toggle }), [theme, toggle]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
