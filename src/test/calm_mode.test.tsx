import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { PreferencesProvider, usePreferences } from '../context';
import { Footer } from '../components/layout/Footer';
import { CommandPalette } from '../components/layout/CommandPalette';
import { FilmGrainOverlay } from '../components/common/FilmGrainOverlay';
import { CursorGlow } from '../components/common/CursorGlow';
import { CustomCursor } from '../components/common/CustomCursor';
import { BootIntro } from '../components/common/BootIntro';
import { SkillsMarquee } from '../components/common/SkillsMarquee';
import { ToastContainer } from '../components/common/Toast';
import { KonamiEasterEgg } from '../components/common/KonamiEasterEgg';

const CalmConsumer = () => {
  const { calmMode, toggleCalmMode } = usePreferences();
  return (
    <div>
      <span data-testid="calm-state">{String(calmMode)}</span>
      <button onClick={toggleCalmMode}>Switch Calm</button>
    </div>
  );
};

describe('Calm Mode, Phase 4/5 Effects & Accessibility Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.className = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('defaults calmMode to ON when prefers-reduced-motion matches reduce', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    render(
      <PreferencesProvider>
        <CalmConsumer />
      </PreferencesProvider>
    );

    expect(screen.getByTestId('calm-state').textContent).toBe('true');
    expect(document.documentElement.classList.contains('calm-mode')).toBe(true);

    window.matchMedia = originalMatchMedia;
  });

  it('toggles Calm mode via Footer control, persists to localStorage, and disables effects', () => {
    render(
      <PreferencesProvider>
        <Footer />
        <FilmGrainOverlay />
        <CursorGlow />
        <CustomCursor />
        <BootIntro forceShow />
        <SkillsMarquee />
      </PreferencesProvider>
    );

    // Initially Calm mode is off
    expect(screen.getByTestId('film-grain-overlay')).toBeTruthy();
    expect(screen.getByTestId('cursor-glow')).toBeTruthy();
    expect(screen.getByText(/Hover to pause/i)).toBeTruthy();

    const calmBtn = screen.getByTestId('footer-calm-toggle');
    act(() => {
      fireEvent.click(calmBtn);
    });

    expect(localStorage.getItem('rvp_calm_mode')).toBe('true');
    expect(document.documentElement.classList.contains('calm-mode')).toBe(true);
    expect(screen.queryByTestId('film-grain-overlay')).toBeNull();
    expect(screen.queryByTestId('cursor-glow')).toBeNull();
    expect(screen.getByText(/Static Index/i)).toBeTruthy();
  });

  it('supports hidden sudo/42 commands, Calm mode toggle, and aria-live toast notifications', () => {
    render(
      <PreferencesProvider>
        <CommandPalette />
        <ToastContainer />
      </PreferencesProvider>
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    });

    const input = screen.getByPlaceholderText(/Type a command/i);

    // Hidden command: sudo
    fireEvent.change(input, { target: { value: 'sudo' } });
    const sudoItem = screen.getByText(/sudo — Request Root Mathematical Authority/i);
    fireEvent.click(sudoItem);

    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Lean 4 axioms hold root authority');

    // Hidden command: 42
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    });
    const input2 = screen.getByPlaceholderText(/Type a command/i);
    fireEvent.change(input2, { target: { value: '42' } });
    fireEvent.click(screen.getByText(/42 — Evaluate Ultimate Combinatorial Constant/i));
    expect(screen.getAllByRole('status').some((el) => el.textContent?.includes('42:'))).toBe(true);
  });

  it('triggers Konami code toast under reduced motion / calm mode', () => {
    localStorage.setItem('rvp_calm_mode', 'true');
    render(
      <PreferencesProvider>
        <KonamiEasterEgg />
        <ToastContainer />
      </PreferencesProvider>
    );

    const keys = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'b',
      'a',
    ];
    act(() => {
      keys.forEach((key) => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key }));
      });
    });

    expect(screen.getByRole('status').textContent).toContain('Konami invariant unlocked');
  });
});
