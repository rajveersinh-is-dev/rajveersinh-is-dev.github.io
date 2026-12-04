import React, { useState, useEffect, useRef } from 'react';
import { usePreferences } from '../../context';
import { subscribeScroll } from '../../utils/rafScheduler';
import { MagneticButton } from '../common/MagneticButton';
import {
  Menu,
  X,
  FileDown,
  Command,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Terminal as TerminalIcon,
  PauseCircle
} from 'lucide-react';

const DEFAULT_DOCUMENT_TITLE =
  'Pardeshi Research Archive — Mathematical Research of Rajveersinh Vishal Pardeshi';

const NAV_LINKS = [
  { label: 'About', href: '#about', section: '§ 1' },
  { label: 'Research', href: '#research-interests', section: '§ 2' },
  { label: 'Projects', href: '#projects', section: '§ 3' },
  { label: 'Preprints', href: '#preprints', section: '§ 4' },
  { label: 'Honors', href: '#achievements', section: '§ 5' },
  { label: 'Skills', href: '#skills', section: '§ 6' },
  { label: 'Curriculum', href: '#education', section: '§ 7' },
  { label: 'CV', href: '#cv', section: '§ 8' },
  { label: 'Timeline', href: '#timeline', section: '§ 9' },
  { label: 'Graph', href: '#connections-graph', section: '§ 10' },
  { label: 'Workbench', href: '#playground', section: '§ 11' },
  { label: 'Contact', href: '#contact', section: '§ 12' },
];

export const Navbar: React.FC = () => {
  const {
    toggleCommandPalette,
    visualEffectsEnabled,
    toggleVisualEffects,
    theme,
    cycleTheme,
    soundEnabled,
    toggleSound,
    calmMode,
    toggleCalmMode,
    toggleTerminal,
    playClick
  } = usePreferences();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('about');
  const scrolledRef = useRef(false);
  const activeSectionRef = useRef('about');
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [showCmdHint, setShowCmdHint] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('rvp_seen_cmd_hint') !== 'true';
  });

  const navLinks = NAV_LINKS;

  useEffect(() => {
    if (!showCmdHint) return;
    const timer = setTimeout(() => {
      setShowCmdHint(false);
      try {
        localStorage.setItem('rvp_seen_cmd_hint', 'true');
      } catch {}
    }, 4500);
    return () => clearTimeout(timer);
  }, [showCmdHint]);

  useEffect(() => {
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let titleTimer: ReturnType<typeof setTimeout> | null = null;
    let cachedDocHeight = 0;
    let cachedWinHeight = 0;
    let cachedMaxScroll = 1;
    let cachedSections: { id: string; top: number }[] = [];

    const measureLayout = (force = false) => {
      const docHeight = Math.max(
        document.documentElement?.scrollHeight || 0,
        document.body?.scrollHeight || 0,
        1
      );
      const winHeight = window.innerHeight || 1;
      if (!force && docHeight === cachedDocHeight && winHeight === cachedWinHeight) {
        return;
      }
      cachedDocHeight = docHeight;
      cachedWinHeight = winHeight;
      const currentScrollY = window.scrollY || window.pageYOffset || 0;
      cachedMaxScroll = Math.max(1, docHeight - winHeight);
      cachedSections = NAV_LINKS
        .map((l) => {
          const el = document.getElementById(l.href.slice(1));
          if (!el) return null;
          const docTop = Math.round(el.getBoundingClientRect().top + currentScrollY);
          return { id: l.href.slice(1), top: docTop };
        })
        .filter((item): item is { id: string; top: number } => item !== null)
        .sort((a, b) => a.top - b.top);
    };

    const syncDocumentTitle = (scrollY: number, sectionId: string) => {
      if (typeof document === 'undefined') return;
      const nextTitle =
        scrollY < 160
          ? DEFAULT_DOCUMENT_TITLE
          : (() => {
              const activeLabel = NAV_LINKS.find((l) => l.href.slice(1) === sectionId)?.label;
              return activeLabel
                ? `${activeLabel} — Pardeshi Research Archive`
                : DEFAULT_DOCUMENT_TITLE;
            })();
      if (document.title !== nextTitle) {
        document.title = nextTitle;
      }
    };

    const updateOnScroll = () => {
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const nextScrolled = scrollY > 20;
      if (nextScrolled !== scrolledRef.current) {
        scrolledRef.current = nextScrolled;
        setScrolled(nextScrolled);
      }

      const progress = Math.min(1, Math.max(0, scrollY / cachedMaxScroll));
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      const scrollPosition = scrollY + 140;
      let currentSection = cachedSections[0]?.id || 'about';
      for (let i = 0; i < cachedSections.length; i++) {
        if (cachedSections[i].top <= scrollPosition) {
          currentSection = cachedSections[i].id;
        }
      }
      if (currentSection !== activeSectionRef.current) {
        activeSectionRef.current = currentSection;
        setActiveSection(currentSection);
      }

      if (titleTimer) clearTimeout(titleTimer);
      titleTimer = setTimeout(() => syncDocumentTitle(scrollY, currentSection), 180);
    };

    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measureLayout(true);
        updateOnScroll();
      }, 180);
    };

    const handleBodyResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measureLayout(false);
        updateOnScroll();
      }, 220);
    };

    measureLayout(true);
    updateOnScroll();

    const unsubscribeScroll = subscribeScroll(updateOnScroll);
    window.addEventListener('resize', handleResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      resizeObserver = new ResizeObserver(handleBodyResize);
      resizeObserver.observe(document.body);
    }

    return () => {
      unsubscribeScroll();
      window.removeEventListener('resize', handleResize);
      if (resizeTimer) clearTimeout(resizeTimer);
      if (titleTimer) clearTimeout(titleTimer);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, []);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        scrolled
          ? 'bg-paper-bg-base/95 border-b border-paper-border-strong py-2.5 shadow-xs'
          : 'bg-paper-bg-base/90 border-b border-paper-border-subtle py-2.5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between gap-2">
          {/* Scholarly Monogram & Masthead Identity */}
          <a
            href="#hero"
            onClick={() => playClick(800)}
            className="flex items-center space-x-2 text-ink-primary hover:text-ink-primary transition-colors group cursor-pointer shrink-0 whitespace-nowrap"
          >
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xs border border-paper-border-strong bg-paper-bg-subtle flex items-center justify-center font-serif text-sm text-academic-seal font-bold shadow-xs transition-colors shrink-0">
              ∇
            </div>
            <div className="flex flex-col">
              <div className="flex items-center space-x-1.5">
                <span className="font-serif text-xs sm:text-sm font-bold tracking-wider text-ink-primary uppercase whitespace-nowrap">
                  Pardeshi Archive
                </span>
                <span className="text-[10px] font-mono px-1 py-0.2 rounded-xs border border-paper-border-subtle text-ink-muted hidden 2xl:inline whitespace-nowrap">
                  VOL. I
                </span>
              </div>
              <span className="text-[10px] text-ink-muted font-serif tracking-normal hidden 2xl:inline whitespace-nowrap">
                R. V. Pardeshi • Mathematical Research
              </span>
            </div>
          </a>

          {/* Editorial Section Index Links (Desktop) */}
          <nav className="hidden lg:flex items-center space-x-0.5 min-w-0" aria-label="Journal Sections Navigation">
            {navLinks.map((link) => {
              const isActive = activeSection === link.href.slice(1);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    playClick(850);
                    window.dispatchEvent(
                      new CustomEvent('rvp:navigate-section', { detail: { id: link.href.slice(1) } })
                    );
                  }}
                  className={`px-1.5 xl:px-2 py-1 text-[11px] xl:text-xs font-serif transition-colors rounded-xs relative cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-ink-primary font-bold'
                      : 'text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-subtle'
                  }`}
                  title={`${link.section} ${link.label}`}
                >
                  {link.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-1 right-1 h-0.5 bg-academic-seal rounded-full" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Masthead Instrument Controls & Actions */}
          <div className="hidden lg:flex items-center space-x-1 shrink-0 whitespace-nowrap">
            {/* Mathematical Terminal (REPL) Launcher */}
            <button
              onClick={toggleTerminal}
              aria-label="Open Mathematical Terminal"
              className="px-1.5 xl:px-2 py-1 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle hover:border-academic-amber text-xs font-mono text-ink-secondary hover:text-ink-primary flex items-center space-x-1 transition-colors cursor-pointer"
              title="Mathematical Terminal / REPL (` or Ctrl+\)"
            >
              <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
              <span className="hidden 2xl:inline">REPL</span>
              <kbd className="text-[9px] font-mono bg-paper-bg-elevated px-1 rounded-xs border border-paper-border-subtle text-ink-muted">
                `
              </kbd>
            </button>

            {/* Bibliographic Concordance Launcher (Ctrl+K) */}
            <div className="relative">
              <button
                onClick={toggleCommandPalette}
                aria-label="Open Command Palette"
                className="px-1.5 xl:px-2 py-1 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle hover:border-paper-border-strong text-xs font-serif text-ink-secondary hover:text-ink-primary flex items-center space-x-1 transition-colors cursor-pointer"
                title="Search Index & Concordance (Ctrl+K)"
              >
                <Command className="w-3.5 h-3.5 text-ink-muted" />
                <span className="font-serif hidden 2xl:inline">Index</span>
                <kbd className="text-[10px] font-mono bg-paper-bg-elevated px-1 py-0.2 rounded-xs border border-paper-border-subtle text-ink-muted">
                  {isMac ? '⌘K' : 'Ctrl+K'}
                </kbd>
              </button>

              {/* Onboarding hint badge for ⌘K */}
              {showCmdHint && (
                <div
                  role="status"
                  onClick={() => {
                    setShowCmdHint(false);
                    try {
                      localStorage.setItem('rvp_seen_cmd_hint', 'true');
                    } catch {}
                  }}
                  className="absolute -bottom-8 right-0 px-2 py-0.5 rounded border border-academic-amber bg-paper-bg-elevated font-mono text-[10px] text-academic-amber shadow-lg animate-fade-in cursor-pointer whitespace-nowrap z-50 flex items-center space-x-1"
                >
                  <span>Press {isMac ? '⌘K' : 'Ctrl+K'} to explore</span>
                  <span className="text-ink-muted text-[9px] ml-1">✕</span>
                </div>
              )}
            </div>

            {/* Subtle Web Audio Feedback Mute Toggle */}
            <button
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute Audio Click Feedback' : 'Enable Audio Click Feedback'}
              className={`p-1.5 rounded-xs border text-xs transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-paper-bg-subtle border-paper-border-subtle hover:border-paper-border-strong text-ink-primary'
                  : 'bg-paper-bg-elevated border-paper-border-subtle text-ink-muted'
              }`}
              title={soundEnabled ? 'Web Audio Feedback Active (Click to Mute)' : 'Web Audio Feedback Muted (Click to Unmute)'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-academic-amber" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Aesthetic Mode Toggle: Night Study -> Archival Paper -> Amber CRT -> Night Study */}
            <MagneticButton>
              <button
                onClick={(e) => cycleTheme({ x: e.clientX, y: e.clientY })}
                aria-label={
                  theme === 'night'
                    ? 'Switch to Warm Archival Paper Mode'
                    : theme === 'paper'
                    ? 'Exit Reading Mode (Switch to Amber Phosphor CRT Mode)'
                    : 'Switch to Deep Espresso Night Mode'
                }
                className={`p-1.5 px-2 rounded-xs border text-xs font-serif flex items-center space-x-1 transition-colors cursor-pointer ${
                  theme === 'paper'
                    ? 'bg-paper-bg-elevated border-paper-border-strong text-ink-primary'
                    : theme === 'amber-crt'
                    ? 'bg-[#1a1408] border-[#805800] text-[#ffd24d]'
                    : 'bg-paper-bg-subtle border-paper-border-subtle hover:border-paper-border-strong text-ink-secondary hover:text-ink-primary'
                }`}
                title={
                  theme === 'night'
                    ? 'Current: Night Study (Click to switch to Archival Paper)'
                    : theme === 'paper'
                    ? 'Current: Archival Paper (Click to switch to Amber Phosphor CRT)'
                    : 'Current: DEC VT220 Amber CRT (Click to switch to Night Study)'
                }
              >
                {theme === 'paper' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-academic-amber" />
                    <span className="hidden 2xl:inline text-[11px] font-serif">Paper</span>
                  </>
                ) : theme === 'amber-crt' ? (
                  <>
                    <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
                    <span className="hidden 2xl:inline text-[11px] font-serif">Amber CRT</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-academic-amber" />
                    <span className="hidden 2xl:inline text-[11px] font-serif">Study</span>
                  </>
                )}
              </button>
            </MagneticButton>

            {/* Visual Dynamics Toggle */}
            <button
              onClick={toggleVisualEffects}
              aria-label={visualEffectsEnabled ? 'Disable Visual Effects' : 'Enable Visual Effects'}
              className={`p-1.5 rounded-xs border text-xs transition-colors cursor-pointer ${
                visualEffectsEnabled
                  ? 'bg-paper-bg-subtle border-paper-border-subtle hover:border-paper-border-strong text-ink-primary'
                  : 'bg-paper-bg-elevated border-paper-border-subtle text-ink-muted'
              }`}
              title={visualEffectsEnabled ? 'Pause Mathematical Canvas Dynamics' : 'Resume Mathematical Canvas Dynamics'}
            >
              {visualEffectsEnabled ? <Eye className="w-4 h-4 text-ink-secondary" /> : <EyeOff className="w-4 h-4" />}
            </button>

            {/* Calm Mode Toggle */}
            <button
              onClick={toggleCalmMode}
              data-testid="navbar-calm-toggle"
              aria-pressed={calmMode}
              aria-label={calmMode ? 'Disable Calm Mode' : 'Enable Calm Mode'}
              className={`p-1.5 px-2 rounded-xs border text-xs font-mono flex items-center space-x-1 transition-colors cursor-pointer ${
                calmMode
                  ? 'border-academic-amber bg-academic-amber/15 text-academic-amber font-semibold'
                  : 'bg-paper-bg-subtle border-paper-border-subtle hover:border-paper-border-strong text-ink-secondary hover:text-ink-primary'
              }`}
              title={calmMode ? 'Calm Mode Active — Click to restore fluid motion' : 'Enable Calm Mode (reduces motion, grain, glow & parallax)'}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline text-[11px]">Calm</span>
            </button>

            {/* Academic Dossier / CV Vector PDF Download */}
            <MagneticButton>
              <a
                href="./Rajveersinh_Vishal_Pardeshi_CV.pdf"
                download="Rajveersinh_Vishal_Pardeshi_CV.pdf"
                onClick={(e) => {
                  playClick(900);
                  e.preventDefault();
                  void import('../../utils/generatePdfCv')
                    .then((m) => m.downloadPdfCv())
                    .catch(() => {});
                }}
                className="px-2 py-1 rounded-xs bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-primary border border-paper-border-strong text-xs font-serif flex items-center space-x-1 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                title="Download official Academic Dossier & Curriculum Vitae (Vector PDF)"
              >
                <FileDown className="w-3.5 h-3.5 text-ink-muted" />
                <span>CV</span>
              </a>
            </MagneticButton>
          </div>

          {/* Mobile Menu & Quick Controls */}
          <div className="flex items-center space-x-1.5 lg:hidden">
            <button
              onClick={toggleTerminal}
              aria-label="Open Mathematical Terminal"
              className="p-1.5 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-academic-amber hover:text-ink-primary"
              title="Mathematical Terminal"
            >
              <TerminalIcon className="w-4 h-4" />
            </button>

            <button
              onClick={toggleSound}
              aria-label="Toggle Mute"
              className="p-1.5 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-ink-secondary hover:text-ink-primary"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-academic-amber" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={toggleCommandPalette}
              aria-label="Open Command Palette"
              className="p-1.5 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-ink-secondary hover:text-ink-primary sm:hidden"
            >
              <Command className="w-4 h-4 text-ink-muted" />
            </button>

            <button
              onClick={() => {
                playClick(750);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              aria-label="Toggle menu"
              className="p-2 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-ink-secondary hover:text-ink-primary cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Journal Index Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-paper-border-strong bg-paper-bg-base/95 px-4 pt-3 pb-6 space-y-3 shadow-lg animate-panel-slide">
          <nav className="grid grid-cols-2 gap-2" aria-label="Mobile Journal Navigation">
            {navLinks.map((link) => {
              const isActive = activeSection === link.href.slice(1);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    playClick(850);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-3 py-2 text-xs font-serif rounded-xs transition-colors border cursor-pointer ${
                    isActive
                      ? 'bg-paper-bg-elevated text-ink-primary border-l-2 border-l-academic-seal border-paper-border-strong font-bold'
                      : 'bg-paper-bg-subtle text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-elevated border-paper-border-subtle'
                  }`}
                >
                  <span className="text-[10px] text-ink-muted mr-1.5 font-mono">{link.section}</span>
                  {link.label}
                </a>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-paper-border-subtle flex flex-col space-y-2">
            <a
              href="./Rajveersinh_Vishal_Pardeshi_CV.pdf"
              download="Rajveersinh_Vishal_Pardeshi_CV.pdf"
              onClick={(e) => {
                playClick(900);
                setMobileMenuOpen(false);
                e.preventDefault();
                void import('../../utils/generatePdfCv')
                  .then((m) => m.downloadPdfCv())
                  .catch(() => {});
              }}
              className="w-full py-2 px-3 rounded-xs bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-primary border border-paper-border-strong text-xs font-serif flex items-center justify-center space-x-2 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-ink-muted" />
              <span>Download Official CV (PDF)</span>
            </a>

            <div className="flex items-center justify-between px-1 pt-1 text-xs font-serif text-ink-muted">
              <button
                onClick={cycleTheme}
                aria-label={
                  theme === 'night'
                    ? 'Switch to Warm Archival Paper Mode'
                    : theme === 'paper'
                    ? 'Exit Reading Mode (Switch to Amber Phosphor CRT Mode)'
                    : 'Switch to Deep Espresso Night Mode'
                }
                className="flex items-center space-x-1.5 py-1 px-2 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle cursor-pointer"
              >
                {theme === 'paper' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-academic-amber" />
                    <span>Archival Paper</span>
                  </>
                ) : theme === 'amber-crt' ? (
                  <>
                    <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
                    <span>Amber CRT</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-academic-amber" />
                    <span>Night Study</span>
                  </>
                )}
              </button>

              <button
                onClick={toggleVisualEffects}
                aria-label={visualEffectsEnabled ? 'Disable Visual Effects' : 'Enable Visual Effects'}
                className="flex items-center space-x-1.5 py-1 px-2 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle cursor-pointer"
              >
                {visualEffectsEnabled ? <Eye className="w-3.5 h-3.5 text-academic-amber" /> : <EyeOff className="w-3.5 h-3.5 text-ink-muted" />}
                <span>{visualEffectsEnabled ? 'Dynamics Active' : 'Dynamics Paused'}</span>
              </button>

              <button
                onClick={toggleCalmMode}
                aria-pressed={calmMode}
                aria-label={calmMode ? 'Disable Calm Mode' : 'Enable Calm Mode'}
                className={`flex items-center space-x-1.5 py-1 px-2 rounded-xs border cursor-pointer ${
                  calmMode
                    ? 'border-academic-amber bg-academic-amber/15 text-academic-amber font-semibold'
                    : 'bg-paper-bg-subtle border-paper-border-subtle text-ink-muted'
                }`}
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>{calmMode ? 'Calm On' : 'Calm Off'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Real-time reading scroll progress spine at bottom edge of header */}
      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-paper-border-subtle/40 overflow-hidden pointer-events-none">
        <div
          ref={progressBarRef}
          className="w-full h-full bg-academic-amber origin-left will-change-transform shadow-[0_0_8px_rgba(245,158,11,0.7)]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </header>
  );
};
