"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";

export type Theme =
  | "school-green"
  | "ocean-blue"
  | "sage-olive"
  | "rose"
  | "sunset"
  | "teal-aurora"
  | "midnight-navy"
  | "dark";

export type FontSize = "sm" | "md" | "lg";

const VALID_THEMES: Theme[] = [
  "school-green",
  "ocean-blue",
  "sage-olive",
  "rose",
  "sunset",
  "teal-aurora",
  "midnight-navy",
  "dark",
];
const VALID_FONT_SIZES: FontSize[] = ["sm", "md", "lg"];

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  resetTheme: () => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  userId: string;
  updateUser: (userId: string) => void;
  getThemeStorageKey: (userId?: string) => string;
  getFontSizeStorageKey: (userId?: string) => string;
  getSidebarStorageKey: (userId?: string) => string;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "school-green",
  setTheme: () => {},
  toggleTheme: () => {},
  resetTheme: () => {},
  fontSize: "md",
  setFontSize: () => {},
  userId: "guest",
  updateUser: () => {},
  getThemeStorageKey: () => "",
  getFontSizeStorageKey: () => "",
  getSidebarStorageKey: () => "",
});

const BROWSER_THEME_KEY = "hpw:e-learning:theme:v1:browser";
const BROWSER_FONT_SIZE_KEY = "hpw:e-learning:fontsize:v1:browser";

function getThemeStorageKey(userId?: string): string {
  if (userId && userId !== "guest") {
    return `hpw:e-learning:theme:v1:user:${userId}`;
  }
  return "hpw:e-learning:theme:v1:guest";
}

function getFontSizeStorageKey(userId?: string): string {
  if (userId && userId !== "guest") {
    return `hpw:e-learning:fontsize:v1:user:${userId}`;
  }
  return "hpw:e-learning:fontsize:v1:guest";
}

function getSidebarStorageKey(userId?: string): string {
  if (userId && userId !== "guest") {
    return `hpw:e-learning:sidebar:v1:user:${userId}`;
  }
  return "hpw:e-learning:sidebar:v1:guest";
}

function isValidTheme(value: string): value is Theme {
  return VALID_THEMES.includes(value as Theme);
}

function isValidFontSize(value: string): value is FontSize {
  return VALID_FONT_SIZES.includes(value as FontSize);
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Abaikan jika localStorage tidak tersedia (private mode / diblokir browser)
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("school-green");
  const [fontSize, setFontSizeState] = useState<FontSize>("md");
  const [currentUserId, setCurrentUserId] = useState<string>("guest");

  // Pulihkan user-id aktif bila ada (hanya ID internal, bukan email/nama)
  useEffect(() => {
    const storedUserId = safeGetItem("user-id");
    if (storedUserId && storedUserId.trim()) {
      setCurrentUserId(storedUserId.trim());
    }
  }, []);

  // Muat preferensi tema & ukuran font dari localStorage (prioritas: user -> browser -> default)
  useEffect(() => {
    const storedUserTheme = safeGetItem(getThemeStorageKey(currentUserId));
    const storedBrowserTheme = safeGetItem(BROWSER_THEME_KEY);
    const resolvedTheme: Theme =
      storedUserTheme && isValidTheme(storedUserTheme)
        ? storedUserTheme
        : storedBrowserTheme && isValidTheme(storedBrowserTheme)
        ? storedBrowserTheme
        : "school-green";
    setThemeState(resolvedTheme);
    document.documentElement.setAttribute("data-theme", resolvedTheme);

    const storedUserFontSize = safeGetItem(getFontSizeStorageKey(currentUserId));
    const storedBrowserFontSize = safeGetItem(BROWSER_FONT_SIZE_KEY);
    const resolvedFontSize: FontSize =
      storedUserFontSize && isValidFontSize(storedUserFontSize)
        ? storedUserFontSize
        : storedBrowserFontSize && isValidFontSize(storedBrowserFontSize)
        ? storedBrowserFontSize
        : "md";
    setFontSizeState(resolvedFontSize);
    document.documentElement.setAttribute("data-font-size", resolvedFontSize);
  }, [currentUserId]);

  // Sinkronisasi perubahan antar-tab di browser yang sama
  useEffect(() => {
    const themeKey = getThemeStorageKey(currentUserId);
    const fontKey = getFontSizeStorageKey(currentUserId);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === themeKey || (currentUserId === "guest" && event.key === BROWSER_THEME_KEY)) {
        const nextTheme: Theme = event.newValue && isValidTheme(event.newValue) ? event.newValue : "school-green";
        setThemeState(nextTheme);
        document.documentElement.setAttribute("data-theme", nextTheme);
      } else if (event.key === fontKey || (currentUserId === "guest" && event.key === BROWSER_FONT_SIZE_KEY)) {
        const nextSize: FontSize = event.newValue && isValidFontSize(event.newValue) ? event.newValue : "md";
        setFontSizeState(nextSize);
        document.documentElement.setAttribute("data-font-size", nextSize);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [currentUserId]);

  const setTheme = useCallback((newTheme: Theme) => {
    if (!isValidTheme(newTheme)) return;
    setThemeState(newTheme);
    safeSetItem(getThemeStorageKey(currentUserId), newTheme);
    safeSetItem(BROWSER_THEME_KEY, newTheme);
    document.documentElement.setAttribute("data-theme", newTheme);
  }, [currentUserId]);

  const setFontSize = useCallback((newSize: FontSize) => {
    if (!isValidFontSize(newSize)) return;
    setFontSizeState(newSize);
    safeSetItem(getFontSizeStorageKey(currentUserId), newSize);
    safeSetItem(BROWSER_FONT_SIZE_KEY, newSize);
    document.documentElement.setAttribute("data-font-size", newSize);
  }, [currentUserId]);

  const toggleTheme = useCallback(() => {
    const currentIndex = VALID_THEMES.indexOf(theme);
    const nextTheme = VALID_THEMES[(currentIndex + 1) % VALID_THEMES.length];
    setTheme(nextTheme);
  }, [theme, setTheme]);

  const resetTheme = useCallback(() => {
    setThemeState("school-green");
    setFontSizeState("md");
    safeRemoveItem(getThemeStorageKey(currentUserId));
    safeRemoveItem(getFontSizeStorageKey(currentUserId));
    safeRemoveItem(BROWSER_THEME_KEY);
    safeRemoveItem(BROWSER_FONT_SIZE_KEY);
    document.documentElement.setAttribute("data-theme", "school-green");
    document.documentElement.setAttribute("data-font-size", "md");
  }, [currentUserId]);

  const updateUser = useCallback((nextUserId: string) => {
    const normalized = nextUserId.trim() || "guest";
    setCurrentUserId(normalized);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        resetTheme,
        fontSize,
        setFontSize,
        userId: currentUserId,
        updateUser,
        getThemeStorageKey,
        getFontSizeStorageKey,
        getSidebarStorageKey,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);