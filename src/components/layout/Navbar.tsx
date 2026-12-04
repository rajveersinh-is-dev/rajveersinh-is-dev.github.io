import React, { useState, useEffect, useRef } from 'react';
import { usePreferences } from '../../context';
import { subscribeScroll } from '../../utils/rafScheduler';
import {
  Menu,
  X,
  FileDown,
  Search,
  Sun,
  Moon,
  Terminal as TerminalIcon
} from 'lucide-react';

const DEFAULT_DOCUMENT_TITLE =
  'Rajveersinh Vishal Pardeshi — Mathematical Research';

const NAV_LINKS = [
  { label: 'About', href: '#about', section: '01' },
  { label: 'Research', href: '#research-interests', section: '02' },
  { label: 'Projects', href: '#projects', section: '03' },
  { label: 'Preprints', href: '#preprints', section: '04' },
  { label: 'Honors', href: '#achievements', section: '05' },
  { label: 'Skills', href: '#skills', section: '06' },
  { label: 'Education', href: '#education', section: '07' },
  { label: 'Graph', href: '#connections-graph', section: '08' },
  { label: 'Lab', href: '#playground', section: '09' },
  { label: 'Contact', href: '#contact', section: '10' },
];

export const Navbar: React.FC = () => {
  const {
    toggleCommandPalette,
    theme,
    cycleTheme,
    playClick
  } = usePreferences();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('about');
  const scrolledRef = useRef(false);
  const activeSectionRef = useRef('about');
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const navLinks = NAV_LINKS;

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
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform bg-paper-bg-base/95 backdrop-blur-md ${
        scrolled
          ? 'border-b border-paper-border-strong py-2 shadow-sm'
          : 'border-b border-paper-border-subtle py-2.5'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex items-center justify-between gap-4">
          {/* Identity Link */}
          <a
            href="#hero"
            onClick={() => playClick(800)}
            className="flex items-center space-x-2 text-ink-primary hover:text-academic-amber transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span className="font-serif text-base text-academic-seal font-bold">∇</span>
            <span className="font-serif text-sm font-semibold tracking-wide">
              R. V. Pardeshi
            </span>
          </a>

          {/* Primary Section Links */}
          <nav
            className="hidden lg:flex items-center justify-center flex-1 min-w-0 gap-1"
            aria-label="Journal Sections Navigation"
          >
            {navLinks.map((link) => {
              const id = link.href.slice(1);
              const isActive = activeSection === id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    playClick(850);
                    window.dispatchEvent(
                      new CustomEvent('rvp:navigate-section', { detail: { id } })
                    );
                  }}
                  className={`inline-flex items-center px-2 py-1 text-xs font-serif transition-colors relative cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-ink-primary font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                  title={`${link.section} · ${link.label}`}
                >
                  {link.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-academic-amber rounded-full" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Compact Action Bar: Search, Theme, CV */}
          <div className="hidden lg:flex items-center gap-2 shrink-0 whitespace-nowrap">
            <button
              onClick={toggleCommandPalette}
              aria-label="Open Command Palette"
              className="px-2.5 py-1 rounded-xs border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-xs font-serif text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Search archive & quick actions (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-ink-muted" />
              <span className="hidden xl:inline text-[11px]">Search</span>
              <kbd className="text-[10px] font-mono text-ink-muted">
                {isMac ? '⌘K' : 'Ctrl+K'}
              </kbd>
            </button>

            <button
              onClick={(e) => cycleTheme({ x: e.clientX, y: e.clientY })}
              aria-label={
                theme === 'night'
                  ? 'Switch to Warm Archival Paper Mode'
                  : theme === 'paper'
                  ? 'Exit Reading Mode (Switch to Amber Phosphor CRT Mode)'
                  : 'Switch to Deep Espresso Night Mode'
              }
              className={`px-2.5 py-1 rounded-xs border border-paper-border-subtle text-xs font-serif inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                theme === 'paper'
                  ? 'bg-paper-bg-elevated text-ink-primary'
                  : theme === 'amber-crt'
                  ? 'bg-[#1a1408] text-[#ffd24d]'
                  : 'bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary'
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
                  <span className="hidden xl:inline text-[11px]">Paper</span>
                </>
              ) : theme === 'amber-crt' ? (
                <>
                  <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
                  <span className="hidden xl:inline text-[11px]">CRT</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-academic-amber" />
                  <span className="hidden xl:inline text-[11px]">Study</span>
                </>
              )}
            </button>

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
              className="px-2.5 py-1 rounded-xs bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-primary border border-academic-amber/50 hover:border-academic-amber text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Download Curriculum Vitae (Vector PDF)"
            >
              <FileDown className="w-3.5 h-3.5 text-academic-amber" />
              <span>CV</span>
            </a>
          </div>

          {/* Mobile Quick Actions */}
          <div className="flex items-center space-x-1.5 lg:hidden">
            <button
              onClick={toggleCommandPalette}
              aria-label="Open Command Palette"
              className="p-1.5 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-ink-secondary hover:text-ink-primary"
            >
              <Search className="w-4 h-4 text-ink-muted" />
            </button>

            <button
              onClick={() => {
                playClick(750);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              aria-label="Toggle menu"
              className="p-1.5 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-ink-secondary hover:text-ink-primary cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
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

          <div className="pt-2 border-t border-paper-border-subtle flex items-center justify-between gap-2">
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
              className="flex-1 py-2 px-3 rounded-xs bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-primary border border-paper-border-strong text-xs font-serif flex items-center justify-center space-x-2 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-ink-muted" />
              <span>Download CV (PDF)</span>
            </a>

            <button
              onClick={(e) => cycleTheme({ x: e.clientX, y: e.clientY })}
              aria-label={
                theme === 'night'
                  ? 'Switch to Warm Archival Paper Mode'
                  : theme === 'paper'
                  ? 'Exit Reading Mode (Switch to Amber Phosphor CRT Mode)'
                  : 'Switch to Deep Espresso Night Mode'
              }
              className="py-2 px-3 rounded-xs bg-paper-bg-subtle border border-paper-border-subtle text-xs font-serif text-ink-secondary flex items-center space-x-1.5 cursor-pointer"
            >
              {theme === 'paper' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-academic-amber" />
                  <span>Paper</span>
                </>
              ) : theme === 'amber-crt' ? (
                <>
                  <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
                  <span>CRT</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-academic-amber" />
                  <span>Study</span>
                </>
              )}
            </button>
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
