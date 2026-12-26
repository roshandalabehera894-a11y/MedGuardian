import React, { createContext, useContext, useEffect, useState } from "react";
import type { CvdTheme, LayoutMode, TextScale } from "../lib/api";

export interface AccessibilitySettings {
  theme: CvdTheme;
  textScale: TextScale;
  layoutMode: LayoutMode;
  legibleFont: boolean;
  reducedMotion: boolean;
  voiceRate: number;
  autoSpeak: boolean;
  language: "en-IN" | "hi-IN";
}

const DEFAULT_SETTINGS: AccessibilitySettings = {
  theme: "luminous",
  textScale: "normal",
  layoutMode: "split",
  legibleFont: false,
  reducedMotion: false,
  voiceRate: 0.9,
  autoSpeak: true,
  language: "en-IN",
};

const STORAGE_KEY = "medguardian_a11y_v1";

interface A11yContextValue {
  settings: AccessibilitySettings;
  updateSettings: (patch: Partial<AccessibilitySettings>) => void;
  resetSettings: () => void;
}

const AccessibilityContext = createContext<A11yContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", settings.theme);
    root.setAttribute("data-text-scale", settings.textScale);
    root.setAttribute("data-legible-font", String(settings.legibleFont));
    root.setAttribute("data-reduced-motion", String(settings.reducedMotion));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const updateSettings = (patch: Partial<AccessibilitySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const resetSettings = () => setSettings(DEFAULT_SETTINGS);

  return (
    <AccessibilityContext.Provider value={{ settings, updateSettings, resetSettings }}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error("useAccessibility must be used inside AccessibilityProvider");
  return ctx;
}
