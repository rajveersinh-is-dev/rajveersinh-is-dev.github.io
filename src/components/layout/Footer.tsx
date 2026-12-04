import React from 'react';
import { profileData, contactData } from '../../data';
import { usePreferences } from '../../context';
import { ArrowUp, Terminal as TerminalIcon, Volume2, VolumeX, Eye, EyeOff, PauseCircle } from 'lucide-react';
import { GithubIcon, LinkedinIcon } from '../common/BrandIcons';

export const Footer: React.FC = () => {
  const {
    theme,
    setTheme,
    playClick,
    toggleTerminal,
    soundEnabled,
    toggleSound,
    visualEffectsEnabled,
    toggleVisualEffects,
    calmMode,
    toggleCalmMode,
  } = usePreferences();

  const scrollToTop = () => {
    playClick(950);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="w-full bg-paper-bg-base text-ink-secondary py-10 mt-16 border-t border-paper-border-subtle select-none">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 space-y-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="font-serif font-bold text-base text-ink-primary">
              {profileData.fullName}
            </div>
            <p className="font-serif italic text-xs text-ink-muted">
              &ldquo;{profileData.tagline}&rdquo;
            </p>
          </div>

          {/* Theme + Study Preferences */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <div className="inline-flex rounded border border-paper-border-subtle bg-paper-bg-subtle p-0.5">
              <button
                onClick={() => {
                  playClick(800);
                  setTheme('night');
                }}
                className={`px-2.5 py-1 rounded-xs transition-colors cursor-pointer ${
                  theme === 'night'
                    ? 'bg-paper-bg-elevated text-ink-primary font-semibold'
                    : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                Night
              </button>
              <button
                onClick={() => {
                  playClick(820);
                  setTheme('paper');
                }}
                className={`px-2.5 py-1 rounded-xs transition-colors cursor-pointer ${
                  theme === 'paper'
                    ? 'bg-paper-bg-elevated text-ink-primary font-semibold'
                    : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                Paper
              </button>
              <button
                onClick={() => {
                  playClick(840);
                  setTheme('amber-crt');
                }}
                className={`px-2.5 py-1 rounded-xs transition-colors cursor-pointer ${
                  theme === 'amber-crt'
                    ? 'bg-[#1a1408] text-[#ffd24d] font-semibold'
                    : 'text-ink-muted hover:text-[#ffd24d]'
                }`}
              >
                CRT
              </button>
            </div>

            <button
              onClick={toggleTerminal}
              aria-label="Open Mathematical Terminal"
              className="px-2.5 py-1 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary inline-flex items-center space-x-1 transition-colors cursor-pointer"
              title="Open Mathematical Terminal / REPL (` or Ctrl+\)"
            >
              <TerminalIcon className="w-3.5 h-3.5 text-academic-amber" />
              <span>REPL</span>
            </button>

            <button
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute Audio Click Feedback' : 'Enable Audio Click Feedback'}
              className="p-1.5 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
              title={soundEnabled ? 'Audio click feedback on' : 'Audio click feedback muted'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-academic-amber" /> : <VolumeX className="w-3.5 h-3.5 text-ink-muted" />}
            </button>

            <button
              onClick={toggleVisualEffects}
              aria-label={visualEffectsEnabled ? 'Disable Visual Effects' : 'Enable Visual Effects'}
              className="p-1.5 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
              title={visualEffectsEnabled ? 'Pause canvas dynamics' : 'Resume canvas dynamics'}
            >
              {visualEffectsEnabled ? <Eye className="w-3.5 h-3.5 text-ink-secondary" /> : <EyeOff className="w-3.5 h-3.5 text-ink-muted" />}
            </button>

            <button
              onClick={toggleCalmMode}
              data-testid="footer-calm-toggle"
              aria-pressed={calmMode}
              aria-label={calmMode ? 'Disable Calm Mode' : 'Enable Calm Mode'}
              className={`px-2.5 py-1 rounded border inline-flex items-center space-x-1 transition-colors cursor-pointer ${
                calmMode
                  ? 'border-academic-amber bg-academic-amber/15 text-academic-amber font-semibold'
                  : 'border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary'
              }`}
              title={calmMode ? 'Calm Mode active' : 'Enable Calm Mode (reduces animations & overlays)'}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>Calm</span>
            </button>
          </div>
        </div>

        {/* Single-Row Colophon & Profiles */}
        <div className="pt-5 border-t border-paper-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono text-ink-muted">
          <div>
            © 2026 {profileData.fullName} · Pune, India
          </div>

          <div className="flex items-center space-x-3">
            <a
              href={contactData.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-academic-amber transition-colors"
              aria-label="GitHub Profile"
            >
              <GithubIcon className="w-4 h-4" />
            </a>
            <a
              href={contactData.orcidUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-academic-amber transition-colors font-bold"
              aria-label="ORCID Archival Record"
            >
              iD
            </a>
            <a
              href={contactData.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-academic-amber transition-colors"
              aria-label="LinkedIn Profile"
            >
              <LinkedinIcon className="w-4 h-4" />
            </a>
            <a
              href="https://github.com/rajveersinh-is-dev/rajveersinh-is-dev.github.io"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-academic-amber transition-colors"
            >
              Source
            </a>
            <button
              onClick={scrollToTop}
              className="pl-2 border-l border-paper-border-subtle hover:text-academic-amber text-ink-primary inline-flex items-center space-x-1 transition-colors cursor-pointer"
              title="Back to top"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Top</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
