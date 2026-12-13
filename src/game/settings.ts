// Device-persisted user settings: sound, vibration, clash speed, and reduced motion.
import { createContext, useContext } from 'react';

export type ClashSpeed = 'normal' | 'fast' | 'step';

export interface GameSettings {
  sound: boolean;
  vibration: boolean;
  clashSpeed: ClashSpeed;
  reducedMotion: boolean;
}

const STORAGE_KEY = 'ninefold.settings.v1';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function defaultSettings(): GameSettings {
  return {
    sound: true,
    vibration: true,
    clashSpeed: 'normal',
    reducedMotion: prefersReducedMotion(),
  };
}

export function loadSettings(): GameSettings {
  const base = defaultSettings();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : base.sound,
      vibration: typeof parsed.vibration === 'boolean' ? parsed.vibration : base.vibration,
      clashSpeed:
        parsed.clashSpeed === 'normal' || parsed.clashSpeed === 'fast' || parsed.clashSpeed === 'step'
          ? parsed.clashSpeed
          : base.clashSpeed,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : base.reducedMotion,
    };
  } catch {
    return base;
  }
}

export function saveSettings(next: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

// Module-level snapshot so non-React hooks (playSound / vibrate) always read current settings.
let liveSettings: GameSettings = loadSettings();

export function getLiveSettings(): GameSettings {
  return liveSettings;
}

export function setLiveSettings(next: GameSettings): void {
  liveSettings = next;
  saveSettings(next);
}

export interface SettingsContextValue {
  settings: GameSettings;
  updateSettings: (patch: Partial<GameSettings>) => void;
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: defaultSettings(),
  updateSettings: () => {},
});

export function useSettings() {
  return useContext(SettingsContext);
}
