import React, { useEffect, useState, useCallback } from 'react';
import {
  PreferencesContext,
  type ThemeMode,
  type TransitionOrigin,
} from './preferences-context';
import { audioService } from '../utils/audioFeedback';
import { runThemeViewTransition } from '../utils/viewTransitions';

function syncThemeClassesToRoot(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'paper') {
    root.classList.add('reading-mode');
    root.classList.remove('dark', 'amber-crt');
  } else if (theme === 'amber-crt') {
    root.classList.add('amber-crt', 'dark');
    root.classList.remove('reading-mode');
  } else {
    root.classList.add('dark');
    root.classList.remove('reading-mode', 'amber-crt');
  }
}

function resolveOrigin(origin?: TransitionOrigin): { x: number; y: number } | undefined {
  if (!origin) return undefined;
  const x = origin.x ?? origin.clientX;
  const y = origin.y ?? origin.clientY;
  if (typeof x === 'number' && typeof y === 'number') {
    return { x, y };
  }
  return undefined;
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const storedTheme = localStorage.getItem('rvp_theme');
      if (storedTheme === 'amber-crt') return 'amber-crt';
      if (storedTheme === 'light' || storedTheme === 'paper') return 'paper';
      if (storedTheme === 'dark' || storedTheme === 'night') return 'night';
      const storedReading = localStorage.getItem('rvp_reading_mode');
      if (storedReading !== null && JSON.parse(storedReading) === true) return 'paper';
      return 'night';
    } catch {
      return 'night';
    }
  });

  const [visualEffectsEnabled, setVisualEffectsEnabledState] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('rvp_visual_effects');
      return stored !== null ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });

  const [readingMode, setReadingModeState] = useState<boolean>(() => {
    try {
      const storedTheme = localStorage.getItem('rvp_theme');
      if (storedTheme === 'amber-crt') return false;
      const stored = localStorage.getItem('rvp_reading_mode');
      if (stored !== null) return JSON.parse(stored);
      if (storedTheme === 'light' || storedTheme === 'paper') return true;
      if (storedTheme === 'dark' || storedTheme === 'night') return false;
      return false;
    } catch {
      return false;
    }
  });

  const [calmMode, setCalmModeState] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('rvp_calm_mode');
      if (stored !== null) return JSON.parse(stored);
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      return false;
    } catch {
      return false;
    }
  });

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('rvp_audio_feedback');
      return stored !== null ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);

  // Sync audio service mute state
  useEffect(() => {
    audioService.setMuted(!soundEnabled);
  }, [soundEnabled]);

  // Sync calm-mode class on <html>
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('calm-mode', calmMode);
    }
  }, [calmMode]);

  const setCalmMode = useCallback((val: boolean) => {
    setCalmModeState(val);
    try {
      localStorage.setItem('rvp_calm_mode', JSON.stringify(val));
    } catch {}
  }, []);

  const toggleCalmMode = useCallback(() => {
    setCalmModeState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rvp_calm_mode', JSON.stringify(next));
      } catch {}
      if (soundEnabled) audioService.playToggle(!next);
      return next;
    });
  }, [soundEnabled]);

  const setVisualEffectsEnabled = (val: boolean) => {
    setVisualEffectsEnabledState(val);
    try {
      localStorage.setItem('rvp_visual_effects', JSON.stringify(val));
    } catch {}
  };

  const toggleVisualEffects = () => {
    setVisualEffectsEnabled(!visualEffectsEnabled);
    if (soundEnabled) audioService.playToggle(!visualEffectsEnabled);
  };

  const persistTheme = useCallback((newTheme: ThemeMode) => {
    const isPaper = newTheme === 'paper';
    setThemeState(newTheme);
    setReadingModeState(isPaper);
    syncThemeClassesToRoot(newTheme);
    try {
      localStorage.setItem('rvp_reading_mode', JSON.stringify(isPaper));
      if (newTheme === 'amber-crt') {
        localStorage.setItem('rvp_theme', 'amber-crt');
      } else if (newTheme === 'paper') {
        localStorage.setItem('rvp_theme', 'light');
      } else {
        localStorage.setItem('rvp_theme', 'dark');
      }
    } catch {}
  }, []);

  const setTheme = useCallback(
    (newTheme: ThemeMode, origin?: TransitionOrigin) => {
      runThemeViewTransition(() => persistTheme(newTheme), resolveOrigin(origin), calmMode);
    },
    [persistTheme, calmMode]
  );

  const cycleTheme = useCallback(
    (origin?: TransitionOrigin) => {
      let next: ThemeMode = 'night';
      if (theme === 'night') next = 'paper';
      else if (theme === 'paper') next = 'amber-crt';
      else next = 'night';

      runThemeViewTransition(() => persistTheme(next), resolveOrigin(origin), calmMode);
      if (soundEnabled) audioService.playClick(1020);
    },
    [theme, persistTheme, calmMode, soundEnabled]
  );

  const setReadingMode = (val: boolean) => {
    const nextTheme: ThemeMode = val ? 'paper' : 'night';
    setTheme(nextTheme);
  };

  const toggleReadingMode = () => {
    const nextTheme: ThemeMode = theme === 'paper' ? 'night' : 'paper';
    setTheme(nextTheme);
    if (soundEnabled) audioService.playToggle(nextTheme === 'paper');
  };

  const setSoundEnabled = (val: boolean) => {
    setSoundEnabledState(val);
    try {
      localStorage.setItem('rvp_audio_feedback', JSON.stringify(val));
    } catch {}
    audioService.setMuted(!val);
    if (val) audioService.playClick(920);
  };

  const toggleSound = () => {
    setSoundEnabled(!soundEnabled);
  };

  const toggleCommandPalette = () => {
    if (soundEnabled) audioService.playClick(780);
    setCommandPaletteOpen((prev) => !prev);
  };

  const toggleTerminal = () => {
    if (soundEnabled) audioService.playClick(880);
    setTerminalOpen((prev) => !prev);
  };

  const playClick = useCallback((pitch?: number) => {
    if (soundEnabled) audioService.playClick(pitch);
  }, [soundEnabled]);

  const playToggle = useCallback((active: boolean) => {
    if (soundEnabled) audioService.playToggle(active);
  }, [soundEnabled]);

  const playLetterClick = useCallback((index?: number, isOrange?: boolean) => {
    if (soundEnabled) audioService.playLetterClick(index, isOrange);
  }, [soundEnabled]);

  // Global Keyboard shortcuts: Ctrl+K (Concordance), Backtick or Ctrl+\ (Terminal), Esc (Close dialogs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable);

      if ((e.key === '`' && !isInput && !e.ctrlKey && !e.metaKey && !e.altKey) ||
          ((e.ctrlKey || e.metaKey) && e.key === '\\')) {
        e.preventDefault();
        if (soundEnabled) audioService.playClick(880);
        setTerminalOpen((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (soundEnabled) audioService.playClick(780);
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (terminalOpen) {
          setTerminalOpen(false);
        } else if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen, terminalOpen, soundEnabled]);

  // Sync theme and reading mode classes to html document
  useEffect(() => {
    syncThemeClassesToRoot(theme);
  }, [theme]);

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        setTheme,
        cycleTheme,
        visualEffectsEnabled,
        setVisualEffectsEnabled,
        toggleVisualEffects,
        readingMode,
        setReadingMode,
        toggleReadingMode,
        calmMode,
        setCalmMode,
        toggleCalmMode,
        commandPaletteOpen,
        setCommandPaletteOpen,
        toggleCommandPalette,
        soundEnabled,
        setSoundEnabled,
        toggleSound,
        terminalOpen,
        setTerminalOpen,
        toggleTerminal,
        playClick,
        playToggle,
        playLetterClick,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
};
