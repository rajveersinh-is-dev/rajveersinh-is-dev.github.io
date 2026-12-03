import { createContext } from 'react';

export type ThemeMode = 'night' | 'paper' | 'amber-crt';

export interface TransitionOrigin {
  x?: number;
  y?: number;
  clientX?: number;
  clientY?: number;
}

export interface PreferencesContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode, origin?: TransitionOrigin) => void;
  cycleTheme: (origin?: TransitionOrigin) => void;
  visualEffectsEnabled: boolean;
  setVisualEffectsEnabled: (enabled: boolean) => void;
  toggleVisualEffects: () => void;
  readingMode: boolean;
  setReadingMode: (enabled: boolean) => void;
  toggleReadingMode: () => void;
  calmMode: boolean;
  setCalmMode: (enabled: boolean) => void;
  toggleCalmMode: () => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  terminalOpen: boolean;
  setTerminalOpen: (open: boolean) => void;
  toggleTerminal: () => void;
  playClick: (pitch?: number) => void;
  playToggle: (active: boolean) => void;
  playLetterClick: (index?: number, isOrange?: boolean) => void;
}

export const PreferencesContext = createContext<PreferencesContextType | undefined>(undefined);
